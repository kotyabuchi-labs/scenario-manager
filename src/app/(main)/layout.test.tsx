import { act, cleanup, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SignupModalWrapper } from './_components/SignupModalWrapper';
import MainLayout from './layout';

const { authUser, serverRow, browserRow, listeners } = vi.hoisted(() => ({
  authUser: {
    id: 'auth-1',
    identities: [],
    user_metadata: {} as Record<string, unknown>,
  },
  serverRow: vi.fn(),
  browserRow: vi.fn(),
  listeners: [] as ((event: string) => void)[],
}));
const buildClient = (maybeSingle: () => unknown) => ({
  auth: {
    getUser: async () => ({ data: { user: authUser }, error: null }),
    onAuthStateChange: (listener: (event: string) => void) => {
      listeners.push(listener);
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
  },
  rpc: () => ({ select: () => ({ maybeSingle }) }),
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => buildClient(serverRow),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => buildClient(browserRow),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
// 外枠のヘッダーやメニューは確かめたいことに関わらないので、登録のダイアログだけを出す
vi.mock('./_components/MainLayoutContent/MainLayoutContent', () => ({
  MainLayoutContent: () => <SignupModalWrapper />,
}));

const FAILED = { data: null, error: { message: 'db', code: '57014' } };
const NO_ROW = { data: null, error: null };

const openPage = async () => {
  render(await MainLayout({ children: null }));
};
/** 画面を開いたあとの、認証状態の変化による利用者情報の取り直し。 */
const refetchOnSignedIn = () =>
  act(async () => {
    for (const listener of listeners) listener('SIGNED_IN');
  });

describe('初回の登録のダイアログ', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listeners.length = 0;
    authUser.user_metadata = {};
  });

  it('利用者の行が無いと確認できた人には開く', async () => {
    serverRow.mockResolvedValue(NO_ROW);

    await openPage();

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('画面を開いたあとの取り直しで、利用者の行が無いと確認できたときも開く', async () => {
    serverRow.mockResolvedValue(FAILED);
    browserRow.mockResolvedValue(NO_ROW);
    await openPage();
    expect(screen.queryByRole('dialog')).toBeNull();

    await refetchOnSignedIn();

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it(
    '利用者情報の取得に失敗しても開かない',
    { meta: { criteria: ['auth.viewer.signup-closed-on-failure'] } },
    async () => {
      serverRow.mockResolvedValue(FAILED);
      browserRow.mockResolvedValue(FAILED);

      await openPage();
      expect(screen.queryByRole('dialog')).toBeNull();

      await refetchOnSignedIn();
      expect(browserRow).toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it(
    'ユーザーIDの欄に Discord のユーザー名、表示名の欄に Discord の表示名が入っている',
    { meta: { criteria: ['profile.signup.defaults'] } },
    async () => {
      authUser.user_metadata = {
        full_name: 'Akane.trpg_1',
        name: 'akane.trpg_1#0',
        custom_claims: { global_name: 'あかね（卓募集中）' },
      };
      const expectDefaults = async () => {
        const dialog = within(await screen.findByRole('dialog'));
        expect(
          dialog.getByRole('textbox', { name: /^ユーザーID/ }),
        ).toHaveValue('Akane.trpg_1');
        expect(dialog.getByRole('textbox', { name: /^表示名/ })).toHaveValue(
          'あかね（卓募集中）',
        );
      };

      serverRow.mockResolvedValue(NO_ROW);
      await openPage();
      await expectDefaults();
      cleanup();

      // サーバーで確認できず、画面を開いたあとの取り直しで未登録と分かったとき
      serverRow.mockResolvedValue(FAILED);
      browserRow.mockResolvedValue(NO_ROW);
      await openPage();
      await refetchOnSignedIn();
      await expectDefaults();
    },
  );
});
