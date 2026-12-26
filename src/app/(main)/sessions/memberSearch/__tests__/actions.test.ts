import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchUsersAction } from '../actions';

import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

const { filterUsers, respond, logError } = vi.hoisted(() => ({
  filterUsers: vi.fn(),
  respond: vi.fn(),
  logError: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ or: filterUsers }) }),
  }),
}));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(text.join('{}'), ...values),
  }),
}));

describe('searchUsersAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respond.mockResolvedValue({ data: [], error: null });
    filterUsers.mockReturnValue({ limit: respond });
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
  });

  it.each([
    ['区切りの記号', 'a,b)c', 'ilike."%a,b)c%"'],
    ['引用符', 'a"b', String.raw`ilike."%a\"b%"`],
    ['バックスラッシュ', String.raw`a\b`, String.raw`ilike."%a\\\\b%"`],
    ['ワイルドカード', '50%_a', String.raw`ilike."%50\\%\\_a%"`],
    ['アスタリスク', 'a*b', String.raw`imatch."a\\*b"`],
  ])('%sを含む語を、1つの文字列として名前とニックネームから探す', async (_name, word, filter) => {
    expect(await searchUsersAction(word)).toEqual(ok([]));
    expect(filterUsers).toHaveBeenCalledExactlyOnceWith(
      `user_name.${filter},nickname.${filter}`,
    );
  });

  it(
    '利用者を確認できないときは、その理由を返し、利用者を探さない',
    { meta: { commonEvidence: ['member-search-viewer'] } },
    async () => {
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const message = `理由 ${reason}`;
        vi.mocked(getCurrentUserId).mockResolvedValue(err({ reason, message }));

        expect(await searchUsersAction('haruka')).toEqual(
          err({ message: `利用者を検索できませんでした。${message}` }),
        );
        expect(filterUsers).not.toHaveBeenCalled();
      }
    },
  );

  it(
    'DB の失敗は、見つからなかった結果にせず、内部の文言を出さずに原因を記録する',
    { meta: { commonEvidence: ['member-search-read-failure'] } },
    async () => {
      const error = { message: 'connection to 10.0.0.5 failed' };
      respond.mockResolvedValue({ data: null, error });

      expect(await searchUsersAction('haruka')).toEqual(
        err({
          message:
            '利用者を検索できませんでした。時間をおいて再度お試しください',
        }),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        '利用者を検索できませんでした: {}',
        error,
      );
    },
  );
});
