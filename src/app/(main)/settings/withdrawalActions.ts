'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isNil } from 'ramda';

import {
  type WithdrawalInput,
  withdrawalSchema,
} from './_components/WithdrawalDialog/schema';
import {
  findWithdrawal,
  getWithdrawalSessions,
  withdrawCurrentUser,
} from './withdrawalAdapter';

import { DISCORD_LOGIN_MARKER_NAME } from '@/lib/discordLoginMarker';
import { getAppLogger } from '@/lib/logger';
import { deleteAllAvatars } from '@/lib/storage/discordAvatar';
import { createClient } from '@/lib/supabase/server';
import { forgetPushSubscriptionId } from '@/lib/webPush/subscriptionCookie';
import { err, ok, type Result } from '@/types/result';

import type { ActionFailure } from '@/lib/actionFailure';
import type { WithdrawalSession } from './interface';

const logger = getAppLogger(['app', 'settings']);

type WithdrawalFailure = ActionFailure & {
  /** 確認で見せたあとに、中止になるセッションが増えていた */
  isSessionsChanged?: true;
};

const WITHDRAWAL_FAILED = err({ message: '退会できませんでした' });

/** 退会すると中止になるか外れる、終わっていないセッション。 */
export const loadWithdrawalSessions = async (): Promise<
  Result<WithdrawalSession[], ActionFailure>
> => {
  const sessions = await getWithdrawalSessions();
  if (sessions.success) return sessions;
  logger.error`退会で変わるセッションを取得できませんでした: ${sessions.error}`;
  return err({ message: 'セッションを読み込めませんでした' });
};

/** 退会の済んだこのブラウザから、画像とログインの跡を消す。退会は済んでいるので、失敗しても記録だけ残す。 */
const cleanUp = async (userId: string) => {
  // 退会したあとは本人がやり直せないので、一度だけ消し直す
  const firstTry = await deleteAllAvatars(userId);
  const deleted = firstTry.success ? firstTry : await deleteAllAvatars(userId);
  if (!deleted.success) {
    logger.error`退会した利用者（${userId}）のアイコンを R2 から消せませんでした: ${deleted.error}`;
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (!isNil(error)) throw error;
  } catch (error) {
    logger.error`退会したあとのログアウトに失敗しました: ${error}`;
  }
  const cookieStore = await cookies();
  cookieStore.delete(DISCORD_LOGIN_MARKER_NAME);
  await forgetPushSubscriptionId();
};

/**
 * ログイン中の本人を退会させて、トップへ移る。戻り値があるのは失敗したときだけ。
 * 同じ受付番号なら、済んだあとに送り直しても成功になる。
 */
export const withdraw = async (
  input: WithdrawalInput,
): Promise<Result<void, WithdrawalFailure>> => {
  const parsed = withdrawalSchema.safeParse(input);
  if (!parsed.success) return WITHDRAWAL_FAILED;

  const withdrawn = await withdrawCurrentUser(parsed.data);
  if (!withdrawn.success && withdrawn.error === 'sessions-changed') {
    return err({
      message: '中止になるセッションが増えました',
      isSessionsChanged: true,
    });
  }

  // 前に送ったものが済んでいると、ログインが無いので失敗する
  const found = withdrawn.success
    ? ok(withdrawn.data)
    : await findWithdrawal(parsed.data.withdrawalId);
  if (!found.success) {
    logger.error`退会が済んだかを確かめられませんでした: ${found.error}`;
    // 済んだか分からないので、失敗とは答えない。画面は応答が無いときと同じく確かめ直す
    throw found.error;
  }
  if (isNil(found.data)) {
    if (!withdrawn.success) {
      logger.error`退会に失敗しました: ${withdrawn.error}`;
    }
    return WITHDRAWAL_FAILED;
  }

  await cleanUp(found.data);
  redirect('/');
};
