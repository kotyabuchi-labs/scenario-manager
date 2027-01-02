import { isNil } from 'ramda';

import { parseTimestamp } from '@/lib/dateTime';
import { getTokyoDate } from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { WithdrawalInput } from './_components/WithdrawalDialog/schema';
import type { WithdrawalSession } from './interface';

type WithdrawalSessionRow =
  Database['public']['Functions']['get_withdrawal_sessions']['Returns'][number];

/** 見せていないセッションが中止になるので、DB が退会を断った */
const SESSIONS_CHANGED_CODE = 'PT409';

const toError = (error: unknown, message: string) =>
  error instanceof Error ? error : new Error(message);

const toRoles = (row: WithdrawalSessionRow): WithdrawalSession['roles'] => [
  ...(row.is_host ? (['host'] as const) : []),
  // 生成される型には出ないが、参加していない主催者では null になる
  ...(row.is_pending || isNil(row.participant_type)
    ? []
    : [row.participant_type]),
];

/** ログイン中の本人が関わっている、終わっていないセッション。開催日の早い順（未定は最後）。 */
export const getWithdrawalSessions = async (): Promise<
  Result<WithdrawalSession[]>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('get_withdrawal_sessions');
    if (!isNil(error)) throw new Error(error.message);
    return ok(
      (data ?? []).map((row) => ({
        sessionId: row.session_id,
        sessionName: row.session_name,
        date: isNil(row.start_at)
          ? null
          : getTokyoDate(parseTimestamp(row.start_at)),
        willCancel: row.will_cancel,
        roles: toRoles(row),
        isPending: row.is_pending,
        confirmedCount: row.confirmed_count,
        pendingCount: row.pending_count,
      })),
    );
  } catch (error) {
    return err(
      toError(error, '終わっていないセッションを取得できませんでした'),
    );
  }
};

/**
 * ログイン中の本人を退会させ、消した利用者の ID を返す。
 * confirmedCancelIds に無いセッションが中止になるときは、何も変えずに sessions-changed を返す。
 */
export const withdrawCurrentUser = async ({
  withdrawalId,
  confirmedCancelIds,
}: WithdrawalInput): Promise<Result<string, Error | 'sessions-changed'>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('withdraw_current_user', {
      p_withdrawal_id: withdrawalId,
      p_cancelled_session_ids: confirmedCancelIds,
    });
    if (error?.code === SESSIONS_CHANGED_CODE) return err('sessions-changed');
    if (!isNil(error)) throw new Error(error.message);
    if (isNil(data)) throw new Error('消した利用者の ID が返りませんでした');
    return ok(data);
  } catch (error) {
    return err(toError(error, '退会できませんでした'));
  }
};

/** この受付番号の退会が済んでいれば、消した利用者の ID。済んでいなければ null。退会したあとは未ログインでも確かめられる。 */
export const findWithdrawal = async (
  withdrawalId: string,
): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('find_withdrawal', {
      p_withdrawal_id: withdrawalId,
    });
    if (!isNil(error)) throw new Error(error.message);
    return ok(data);
  } catch (error) {
    return err(toError(error, '退会が済んだかを確かめられませんでした'));
  }
};
