import { isNil } from 'ramda';

import { getSessionChannelTemplate } from './channelTemplateAdapter';
import {
  BOT_PERMISSIONS_SHORT_MESSAGE,
  CHANNEL_GUILDS_FAILED_MESSAGE,
  CHANNELS_NOT_CREATED_MESSAGE,
} from './messages';

import {
  checkBotPermissions,
  createSessionChannels,
  findMissingMembers,
  listGuildChoices,
} from '@/lib/discordBot';
import { err, ok, type Result } from '@/types/result';

import type { GuildChoice } from '@/workers/discord-bot/channels/types';
import type {
  ChannelCreationFailure,
  ChannelGuilds,
  ChannelProgress,
  MissingMemberNames,
} from '../interface';

/**
 * チャンネルの作成先の候補を、すべてのページの分まとめて返す。
 * 続きの位置は、参加していないサーバーの ID のことがあるので返さない
 */
export const getChannelGuilds = async (
  userId: string,
): Promise<Result<ChannelGuilds>> => {
  const guilds: GuildChoice[] = [];
  let cursor: string | null = null;
  while (true) {
    const page = await listGuildChoices(userId, cursor);
    if (!page.success) {
      return page.error.code === 'DISCORD_NOT_LINKED'
        ? ok({ status: 'unlinked' })
        : err(new Error(CHANNEL_GUILDS_FAILED_MESSAGE));
    }
    const { nextCursor, botInvite } = page.data;
    guilds.push(...page.data.guilds);
    if (isNil(nextCursor)) return ok({ status: 'linked', guilds, botInvite });
    cursor = nextCursor;
  }
};

/** チャンネルの作成・削除が、いまどこまで進んでいるか */
export const getChannelProgress = async (
  sessionId: string,
): Promise<Result<ChannelProgress>> => {
  const template = await getSessionChannelTemplate(sessionId);
  if (!template.success) return err(template.error);
  if (isNil(template.data)) return ok('none');
  const { created, isCreating } = template.data;
  if (!isNil(created)) return ok(created.isDeleting ? 'deleting' : 'created');
  return ok(isCreating ? 'creating' : 'none');
};

/**
 * 確定した参加者と主催者のうち、選んだサーバーのチャンネルにまだ入れない人。
 * もう作られていれば、作成を頼めば画面がその状態に変わるので、確かめずに誰もいないと返す。
 * 作成中は、止まった記録を Bot が取り直して作ることがあるので確かめる
 */
export const getMissingMembers = async (
  userId: string,
  sessionId: string,
  guildId: string,
): Promise<Result<MissingMemberNames>> => {
  const failed = err(new Error(CHANNELS_NOT_CREATED_MESSAGE));
  const progress = await getChannelProgress(sessionId);
  if (!progress.success) return failed;
  const notInGuild: string[] = [];
  const notLinked: string[] = [];
  let offset: number | null = progress.data === 'created' ? null : 0;
  while (!isNil(offset)) {
    const page = await findMissingMembers(
      { sessionId, guildId, templateId: null, appUserId: userId },
      offset,
    );
    if (!page.success) return failed;
    notInGuild.push(...page.data.notInGuild);
    notLinked.push(...page.data.notLinked);
    offset = page.data.nextOffset;
  }
  return ok({ notInGuild, notLinked });
};

/**
 * セッションに選ばれている構成で、チャンネルを作る。
 * ほかの人が先に作っていたか作っている途中なら、画面をその状態に変えればよいので成功とする
 */
export const createChannels = async (
  userId: string,
  sessionId: string,
  guildId: string,
): Promise<Result<void, ChannelCreationFailure>> => {
  const result = await createSessionChannels({
    sessionId,
    guildId,
    templateId: null,
    appUserId: userId,
  });
  if (result.success) return ok(undefined);

  switch (result.error.code) {
    case 'ALREADY_EXISTS':
      return ok(undefined);
    case 'BOT_MISSING_PERMISSIONS': {
      const check = await checkBotPermissions(userId, guildId);
      return err({
        message: BOT_PERMISSIONS_SHORT_MESSAGE,
        // 確かめ直して足りていたときは、足す権限が無いので添えない
        ...(check.success &&
          check.data.missing.length > 0 && { botPermissions: check.data }),
      });
    }
    case 'IN_PROGRESS':
    case 'UNREACHABLE': {
      // 返事が途切れても、作成は進んでいることがある。Bot が失敗と答えたときは、片付けの途中の記録を作成中と取り違えるので読まない
      const progress = await getChannelProgress(sessionId);
      return progress.success && progress.data !== 'none'
        ? ok(undefined)
        : err({ message: CHANNELS_NOT_CREATED_MESSAGE });
    }
    default:
      return err({ message: CHANNELS_NOT_CREATED_MESSAGE });
  }
};
