import { isNil } from 'ramda';

import { runChannelMaintenance } from './channels/maintenance';
import {
  runRequestedDeletions,
  startRequestedDeletion,
} from './channels/requestedDeletion';
import {
  createSessionChannels,
  listManageableGuilds,
} from './channels/service';
import { syncCommands } from './commands/registration';
import { routeInteraction } from './interactions';
import { runNotifications } from './notifications/run';
import { ephemeral } from './responses';
import { CHANNEL_MAINTENANCE_CRON, REQUESTED_DELETION_CRON } from './schedules';
import { verifyDiscordRequest } from './verify';

import { WorkerEntrypoint, waitUntil } from 'cloudflare:workers';
import { getAppLogger, setupLogger } from '@/lib/logger';

import type { APIInteraction } from 'discord-api-types/v10';
import type { Result } from '@/types/result';
import type {
  ChannelError,
  CreatedSessionChannels,
  CreateSessionChannelsInput,
  ManageableGuild,
} from './channels/types';
import type { DiscordBotEnv } from './env';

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
    return Response.json(
      ephemeral(
        'コマンドを実行できませんでした。時間をおいてもう一度お試しください。',
      ),
    );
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
    if (controller.cron === REQUESTED_DELETION_CRON) {
      try {
        await runRequestedDeletions(env);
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
 * アプリ（Next.js Worker）から Service Binding の RPC で呼ぶ口。
 * 名前付きエントリポイントは公開 URL からは呼べないため、共有シークレットなしで内部 API にできる。
 */
export class SessionChannelsService extends WorkerEntrypoint<DiscordBotEnv> {
  /** チャンネルを作れるサーバーの一覧 */
  async listManageableGuilds(
    appUserId: string,
  ): Promise<Result<ManageableGuild[], ChannelError>> {
    await setupLogger();
    return listManageableGuilds(this.env, appUserId);
  }

  /** セッション用のカテゴリとチャンネルを作成する */
  async createSessionChannels(
    input: CreateSessionChannelsInput,
  ): Promise<Result<CreatedSessionChannels, ChannelError>> {
    await setupLogger();
    return createSessionChannels(this.env, input);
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
