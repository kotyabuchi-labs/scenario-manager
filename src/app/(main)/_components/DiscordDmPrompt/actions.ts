'use server';

import { revalidatePath } from 'next/cache';

import { isDiscordDmEnabledAs, saveDiscordDmAnswer } from './adapter';
import {
  DISCORD_DM_ANSWER_FAILURE_MESSAGES,
  type DiscordDmAnswer,
  type DiscordDmAnswerFailure,
  discordDmAnswerSchema,
} from './schema';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'auth']);

const fail = (
  reason: DiscordDmAnswerFailure['reason'],
  message: string = DISCORD_DM_ANSWER_FAILURE_MESSAGES[reason],
) => err({ reason, message });

/**
 * 登録済みで未回答の本人の、DM通知の最初の回答を保存する。
 * 確認を開いたまま別の人がログインし直していたら、その人の回答として保存しない。
 * 応答が届かずに送り直したもの（isResend）は、同じ回答が済んでいれば成功にする。
 */
export const answerDiscordDm = async (
  answer: DiscordDmAnswer,
  isResend: boolean,
): Promise<Result<void, DiscordDmAnswerFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    const { reason, message } = viewer.error;
    return fail(
      reason === 'unavailable' ? 'failed' : 'viewer-changed',
      message,
    );
  }

  const parsed = discordDmAnswerSchema.safeParse(answer);
  if (!parsed.success) return fail('failed');
  if (parsed.data.viewerId !== viewer.data) return fail('viewer-changed');

  const saved = await saveDiscordDmAnswer(parsed.data.enabled);
  if (!saved.success) {
    logger.error`DM通知の確認への回答を保存できませんでした: ${saved.error}`;
    return fail('failed');
  }
  if (saved.data === 'viewer-changed') {
    logger.warn`DM通知の確認への回答を保存する直前に、ログインか登録が無くなりました`;
  }
  if (saved.data !== 'saved') {
    const isSettled =
      isResend &&
      saved.data === 'already-answered' &&
      (await isDiscordDmEnabledAs(parsed.data.enabled));
    if (!isSettled) return fail(saved.data);
  }

  revalidatePath('/', 'layout');
  return ok(undefined);
};
