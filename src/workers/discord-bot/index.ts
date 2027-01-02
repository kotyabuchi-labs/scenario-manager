import { isNil } from 'ramda';

import { checkBotPermissions, listGuildChoices } from './channels/guildChoices';
import { runChannelMaintenance } from './channels/maintenance';
import {
  runRequestedDeletions,
  startRequestedDeletion,
} from './channels/requestedDeletion';
import { createSessionChannels, findMissingMembers } from './channels/service';
import { syncCommands } from './commands/registration';
import { reportUnusedFeedbackImages } from './feedbackImages/run';
import { routeInteraction } from './interactions';
import { runNotifications } from './notifications/run';
import { deliverNextPush } from './push/deliver';
import { runPushDeliveries } from './push/run';
import { ephemeral } from './responses';
import {
  CHANNEL_MAINTENANCE_CRON,
  EVERY_MINUTE_CRON,
  isDailyRun,
} from './schedules';
import { verifyDiscordRequest } from './verify';

import { exports, WorkerEntrypoint, waitUntil } from 'cloudflare:workers';
import { getAppLogger, setupLogger } from '@/lib/logger';

import type { APIInteraction } from 'discord-api-types/v10';
import type { Result } from '@/types/result';
import type {
  BotPermissionCheck,
  ChannelError,
  CreatedSessionChannels,
  CreateSessionChannelsInput,
  GuildChoicesPage,
  MissingMembers,
} from './channels/types';
import type { DiscordBotEnv } from './env';

/**
 * この Worker 自身の名前付きエントリポイントを、別の実行として呼ぶ口。
 * 型は全体に効く宣言（Cloudflare.GlobalProps）でも付けられるが、アプリと tsconfig を共有しているのでここに書く
 */
type BotExports = {
  PushSender: PushSender;
  FeedbackImageCleaner: FeedbackImageCleaner;
};

const INTERACTIONS_PATH = '/interactions';
/** 署名タイムスタンプの許容ずれ（リプレイ対策） */
const MAX_TIMESTAMP_SKEW_SECONDS = 300;
const logger = getAppLogger(['app', 'discord-bot']);

const isFreshTimestamp = (timestamp: string | null): boolean => {
  if (isNil(timestamp)) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return false;
  return Math.abs(Date.now() / 1000 - seconds) <= MAX_TIMESTAMP_SKEW_SECONDS;
};

/** 署名検証済みボディを Interaction として最低限の形だけ確認して取り出す */
const parseInteraction = (body: string): APIInteraction | null => {
  try {
    const parsed: unknown = JSON.parse(body);
    if (
      typeof parsed === 'object' &&
      !isNil(parsed) &&
      'type' in parsed &&
      typeof parsed.type === 'number'
    ) {
      // 署名検証で Discord 発であることは保証済み。形の詳細は discord-api-types に委ねる
      return parsed as APIInteraction;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Discord からの Interaction（スラッシュコマンド等）を受ける
 */
const handleInteractionRequest = async (
  request: Request,
  env: DiscordBotEnv,
): Promise<Response> => {
  const body = await new Response(request.body).text();
  const timestamp = request.headers.get('X-Signature-Timestamp');
  const isValid =
    isFreshTimestamp(timestamp) &&
    (await verifyDiscordRequest({
      publicKeyHex: env.DISCORD_PUBLIC_KEY,
      signatureHex: request.headers.get('X-Signature-Ed25519'),
      timestamp,
      body,
    }));
  // Discord は署名不正のリクエストに 401 を返すことを要求している
  if (!isValid) {
    return new Response('invalid request signature', { status: 401 });
  }

  const interaction = parseInteraction(body);
  if (isNil(interaction)) return new Response('bad request', { status: 400 });

  try {
    const response = await routeInteraction(interaction, env);
    return Response.json(response);
  } catch (e) {
    logger.error`Interaction の処理で例外: ${e}`;
    return Response.json(ephemeral('コマンドを実行できませんでした。'));
  }
};

export default {
  async fetch(request, env): Promise<Response> {
    await setupLogger();
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === INTERACTIONS_PATH) {
      return handleInteractionRequest(request, env);
    }
    return new Response('not found', { status: 404 });
  },

  async scheduled(controller, env): Promise<void> {
    await setupLogger();
    if (controller.cron === EVERY_MINUTE_CRON) {
      const usedRequests = await runPushDeliveries(env, () =>
        (exports as BotExports).PushSender.deliverNext(),
      );
      try {
        await runRequestedDeletions(env, usedRequests);
      } catch (e) {
        logger.error`頼まれた削除の処理で例外: ${e}`;
      }
      return;
    }
    if (controller.cron === CHANNEL_MAINTENANCE_CRON) {
      try {
        const summary = await runChannelMaintenance(env);
        logger.info`チャンネルの定期処理: ${summary}`;
      } catch (e) {
        logger.error`チャンネルの定期処理で例外: ${e}`;
      }
      const synced = await syncCommands(env);
      if (!synced.success) {
        logger.error`コマンドを登録できませんでした（次の回でやり直す）: ${synced.error}`;
      }
      if (isDailyRun(controller.scheduledTime)) {
        try {
          await (exports as BotExports).FeedbackImageCleaner.run();
        } catch (e) {
          // 別の実行から届いた例外は、そのまま渡すと文が消える
          logger.error`フィードバックの画像の確認で例外: ${e instanceof Error ? e.message : e}`;
        }
      }
      return;
    }
    try {
      const summary = await runNotifications(env);
      logger.info`通知処理: ${summary}`;
    } catch (e) {
      logger.error`通知処理で例外: ${e}`;
    }
  },
} satisfies ExportedHandler<DiscordBotEnv>;

/**
 * プッシュ通知を1件だけ送る、この Worker 自身から呼ぶ口。
 * 暗号化に CPU を使うので、1件ごとに別の実行に分けて、CPU 時間の上限（無料プランは1回10ミリ秒）に収める
 */
export class PushSender extends WorkerEntrypoint<DiscordBotEnv> {
  async deliverNext(): Promise<void> {
    await setupLogger();
    await deliverNextPush(this.env);
  }
}

/**
 * 使われていないフィードバックの画像を確かめる、この Worker 自身から呼ぶ口。
 * チャンネルの定期処理と同じ回に動くので、別の実行に分けて、呼び出しの回数と CPU 時間の上限を分け合わないようにする
 */
export class FeedbackImageCleaner extends WorkerEntrypoint<DiscordBotEnv> {
  async run(): Promise<void> {
    await setupLogger();
    await reportUnusedFeedbackImages(this.env);
  }
}

/**
 * アプリ（Next.js Worker）から Service Binding の RPC で呼ぶ口。
 * 名前付きエントリポイントは公開 URL からは呼べないため、共有シークレットなしで内部 API にできる。
 */
export class SessionChannelsService extends WorkerEntrypoint<DiscordBotEnv> {
  /** 頼んだ人が参加しているサーバーを、1ページ分返す */
  async listGuildChoices(
    appUserId: string,
    cursor: string | null,
  ): Promise<Result<GuildChoicesPage, ChannelError>> {
    await setupLogger();
    return listGuildChoices(this.env, appUserId, cursor);
  }

  /** 選んだサーバーで、作成に必要な Bot の権限が足りているかを確かめる */
  async checkBotPermissions(
    appUserId: string,
    guildId: string,
  ): Promise<Result<BotPermissionCheck, ChannelError>> {
    await setupLogger();
    return checkBotPermissions(this.env, appUserId, guildId);
  }

  /** 作る前に、まだチャンネルに入れない人を確かめる */
  async findMissingMembers(
    input: CreateSessionChannelsInput,
    offset: number,
  ): Promise<Result<MissingMembers, ChannelError>> {
    await setupLogger();
    return findMissingMembers(this.env, input, offset);
  }

  /**
   * セッション用のカテゴリとチャンネルを作成する。
   * 呼び出し元が切れるとこの実行も打ち切られるので、終わるまで続けるよう頼んでおく
   */
  async createSessionChannels(
    input: CreateSessionChannelsInput,
  ): Promise<Result<CreatedSessionChannels, ChannelError>> {
    await setupLogger();
    const creation = createSessionChannels(this.env, input);
    waitUntil(
      creation.catch((e: unknown) => {
        logger.error`チャンネル作成で例外: ${input.sessionId} ${e}`;
      }),
    );
    return creation;
  }

  /**
   * 頼まれたチャンネルの削除を始める。終わるのは待たせない。
   * 頼めるかはアプリが確かめて記録しているので、ここでは記録された依頼だけを見る
   */
  async startRequestedDeletion(sessionId: string): Promise<void> {
    await setupLogger();
    waitUntil(
      startRequestedDeletion(this.env, sessionId).catch((e: unknown) => {
        logger.error`頼まれた削除で例外（1分ごとの処理が続ける）: ${sessionId} ${e}`;
      }),
    );
  }
}
