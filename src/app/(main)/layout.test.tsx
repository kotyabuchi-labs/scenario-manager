import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainLayout from './layout';

import { waitForDiscordDmQuestionFocus } from '@/__tests__/helpers/discordDmQuestion';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { useAuthPrompt } from '@/components/blocks/AuthPrompt';

const {
  authUser,
  getUser,
  loginMarker,
  answerDiscordDm,
  serverRow,
  browserRow,
  listeners,
} = vi.hoisted(() => ({
  authUser: {
    id: 'auth-1',
    /** Discord のつながりに入っている情報 */
    identities: [] as {
      provider: string;
      id: string;
      identity_data: Record<string, unknown>;
    }[],
  },
  getUser: vi.fn(),
  /** 端末にある、Discord でログインした目印の Cookie の値。 */
  loginMarker: { value: undefined as string | undefined },
  answerDiscordDm: vi.fn(),
  serverRow: vi.fn(),
  browserRow: vi.fn(),
  listeners: [] as ((event: string) => void)[],
}));
const buildClient = (maybeSingle: () => unknown) => ({
  auth: {
    getUser,
    onAuthStateChange: (listener: (event: string) => void) => {
      listeners.push(listener);
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
  },
  rpc: () => ({ maybeSingle, select: () => ({ maybeSingle }) }),
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => buildClient(serverRow),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => buildClient(browserRow),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'discord-login' && loginMarker.value !== undefined
        ? { name, value: loginMarker.value }
        : undefined,
  }),
}));
vi.mock('./_components/DiscordDmPrompt/actions', () => ({ answerDiscordDm }));
// 外枠のヘッダーやメニューは確かめたいことに関わらないので、ダイアログだけを出す
const hidden = vi.hoisted(() => () => null);
vi.mock('./_components/DesktopHeader/DesktopHeader', () => ({
  DesktopHeader: hidden,
}));
vi.mock('./_components/MainLayoutContent/AuthPopupListener', () => ({
  AuthPopupListener: hidden,
}));
vi.mock('./_components/MainLayoutContent/PushMessageListener', () => ({
  PushMessageListener: hidden,
}));
vi.mock('./_components/MainLayoutContent/ResetListReturnPosition', () => ({
  ResetListReturnPosition: hidden,
}));
vi.mock('@/components/blocks/BottomNav', () => ({ BottomNav: hidden }));
vi.mock('@/components/blocks/GlobalHeader', () => ({ GlobalHeader: hidden }));
vi.mock('@/components/blocks/NotificationBell', () => ({
  RefetchNotificationsOnNavigation: hidden,
}));
vi.mock('@/components/blocks/SideMenu', () => ({ SideMenu: hidden }));
vi.mock('@/components/blocks/SpeedDialFAB', () => ({ SpeedDialFAB: hidden }));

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

beforeEach(() => {
  vi.resetAllMocks();
  mockVisibleClientRects();
  listeners.length = 0;
  authUser.identities = [{ provider: 'discord', id: '100', identity_data: {} }];
  loginMarker.value = undefined;
  getUser.mockResolvedValue({ data: { user: authUser }, error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('初回の登録のダイアログ', () => {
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
      authUser.identities = [
        {
          provider: 'discord',
          id: '100',
          identity_data: {
            full_name: 'Akane.trpg_1',
            name: 'akane.trpg_1#0',
            custom_claims: { global_name: 'あかね（卓募集中）' },
          },
        },
      ];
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

describe('登録済みの利用者へのDM通知の確認', () => {
  const registered = (answeredAt: string | null = null, userId = 'user-1') => ({
    data: {
      user_id: userId,
      discord_account_id: '100',
      nickname: '太郎',
      image: null,
      role: 'MEMBER',
      discord_dm_answered_at: answeredAt,
    },
    error: null,
  });
  const prompt = () => screen.queryByRole('dialog', { name: 'Discordの通知' });
  const accept = async () => {
    await waitForDiscordDmQuestionFocus();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: '受け取る' }));
  };
  const LoginButton = () => {
    const openAuthPrompt = useAuthPrompt();
    return (
      <button type="button" onClick={() => openAuthPrompt({ message: '' })}>
        ログイン
      </button>
    );
  };

  it('本人がログインした目印のある、未回答の利用者に出す', async () => {
    loginMarker.value = authUser.id;
    serverRow.mockResolvedValue(registered());

    await openPage();

    expect(prompt()).toBeInTheDocument();
  });

  it('目印が無いか、別の人のものなら出さない', async () => {
    serverRow.mockResolvedValue(registered());

    await openPage();
    expect(prompt()).toBeNull();

    loginMarker.value = 'auth-2';
    await openPage();
    expect(prompt()).toBeNull();
  });

  it('Discord を連携していない利用者には、目印があっても出さない', async () => {
    loginMarker.value = authUser.id;
    const { data, error } = registered();
    serverRow.mockResolvedValue({
      data: { ...data, discord_account_id: null },
      error,
    });

    await openPage();

    expect(prompt()).toBeNull();
  });

  it('回答済みなら、目印があっても出さない', async () => {
    loginMarker.value = authUser.id;
    serverRow.mockResolvedValue(registered('2026-12-24T00:00:00Z'));

    await openPage();

    expect(prompt()).toBeNull();
  });

  it('利用者情報を取得できなかったときは出さない', async () => {
    loginMarker.value = authUser.id;
    serverRow.mockResolvedValue(FAILED);

    await openPage();

    expect(prompt()).toBeNull();
  });

  it('確認を出した利用者の ID を添えて回答し、別の人に替わったらその人にも尋ねる', async () => {
    loginMarker.value = authUser.id;
    serverRow.mockResolvedValue(registered());
    answerDiscordDm.mockResolvedValue({ success: true, data: undefined });
    const { rerender } = render(await MainLayout({ children: null }));

    await accept();
    await waitFor(() => expect(prompt()).toBeNull());
    expect(answerDiscordDm).toHaveBeenCalledExactlyOnceWith(
      { viewerId: 'user-1', enabled: true },
      false,
    );

    serverRow.mockResolvedValue(registered(null, 'user-2'));
    rerender(await MainLayout({ children: null }));
    expect(prompt()).toBeInTheDocument();
  });

  it('ログイン案内からPCのポップアップでログインすると、案内が閉じ、フォーカスは質問に移る', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const children = <LoginButton />;
    const { rerender } = render(await MainLayout({ children }));
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'ログイン' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Discordで続ける' }),
      ).toHaveFocus(),
    );

    // ポップアップで済んだログインのあと、開いていた画面がサーバーの内容を取り直す
    loginMarker.value = authUser.id;
    getUser.mockResolvedValue({ data: { user: authUser }, error: null });
    serverRow.mockResolvedValue(registered());
    rerender(await MainLayout({ children }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'ログイン / 新規登録' }),
      ).toBeNull(),
    );
    await waitForDiscordDmQuestionFocus();
    // 閉じた案内がフォーカスを元のボタンに戻すのは、次のフレーム以降になる
    await new Promise((resolve) => setTimeout(resolve, 100));
    await waitForDiscordDmQuestionFocus();
    expect(prompt()).toBeInTheDocument();
  });
});

describe('未ログインの利用者', () => {
  it(
    'ログインした目印が端末に残っていても、登録のダイアログもDM通知の確認も出さない',
    { meta: { criteria: ['auth.access.guest-no-onboarding'] } },
    async () => {
      loginMarker.value = authUser.id;
      getUser.mockResolvedValue({ data: { user: null }, error: null });
      serverRow.mockResolvedValue(NO_ROW);
      browserRow.mockResolvedValue(NO_ROW);

      await openPage();

      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );
});
