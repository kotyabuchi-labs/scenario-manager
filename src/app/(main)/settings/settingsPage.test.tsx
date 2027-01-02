import {
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateDiscordDmPreference } from './actions';
import { getNotificationOptOuts } from './adapter';
import { countOwnChannelTemplates } from './channel-templates/adapter';
import ErrorPage from './error';
import SettingsPage, { metadata } from './page';
import { loadWithdrawalSessions } from './withdrawalActions';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { logout } from '@/app/(auth)/logout/actions';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { getCurrentUser } from '@/db/currentUser';
import * as supabaseServer from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { ReactNode } from 'react';
import type { UserRow } from '@/db/helpers';

vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: '01HUSER0000000000000000001' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/lib/supabase/client');
vi.mock('@/db/currentUser');
vi.mock('./actions', () => ({
  updateDiscordDmPreference: vi.fn(),
  updateDiscordDmKind: vi.fn(),
}));
vi.mock('./adapter', () => ({ getNotificationOptOuts: vi.fn() }));
vi.mock('./channel-templates/adapter', () => ({
  countOwnChannelTemplates: vi.fn(),
}));
vi.mock('./withdrawalActions', () => ({
  loadWithdrawalSessions: vi.fn(),
  withdraw: vi.fn(),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/settings',
}));

const userRow: UserRow = {
  userId: '01HUSER0000000000000000001',
  authUserId: 'auth-1',
  discordAccountId: '123',
  discordDmAnsweredAt: null,
  discordDmEnabled: false,
  userName: 'akane_trpg',
  nickname: 'あかね',
  bio: '週末に遊んでいます。',
  favoriteScenarios: null,
  image: '/api/avatars/akane.webp',
  role: 'MODERATOR',
  lastloginAt: null,
  createdAt: '2026-04-11T15:00:00+00:00',
  updatedAt: '2026-04-11T15:00:00+00:00',
  withdrawalId: null,
  withdrawnAt: null,
};

const DISCORD_IDENTITY = {
  provider: 'discord',
  identity_data: { custom_claims: { global_name: 'あかね（Discord）' } },
};
const GOOGLE_IDENTITY = {
  provider: 'google',
  identity_data: { email: 'akane@example.com', full_name: '山田 茜' },
};

type OpenOptions = {
  isLoggedIn?: boolean;
  /** 連携しているログイン方法と、認証先から届いたアカウントの情報 */
  identities?: { provider: string; identity_data: Record<string, unknown> }[];
  user?: Partial<UserRow>;
  /** 失敗させる問い合わせ（認証サーバー・自分の行・受け取らない種類・テンプレートの数） */
  failing?: 'auth' | 'user' | 'optOuts' | 'templates';
};

const openPage = async ({
  isLoggedIn = true,
  identities = [DISCORD_IDENTITY],
  user = {},
  failing,
}: OpenOptions = {}) => {
  const authFailure =
    failing === 'auth'
      ? new AuthRetryableFetchError('Service Unavailable', 503)
      : new AuthSessionMissingError();
  const isConfirmed = isLoggedIn && failing !== 'auth';
  vi.spyOn(supabaseServer, 'createClient').mockResolvedValue({
    auth: {
      getUser: async () =>
        isConfirmed
          ? {
              data: { user: { id: 'auth-1', user_metadata: {}, identities } },
              error: null,
            }
          : { data: { user: null }, error: authFailure },
    },
  } as never);
  vi.mocked(getCurrentUser).mockResolvedValue(
    failing === 'user'
      ? err(new Error('canceling statement due to statement timeout'))
      : ok({ ...userRow, ...user }),
  );
  vi.mocked(countOwnChannelTemplates).mockResolvedValue(
    failing === 'templates' ? err(new Error('timeout')) : ok(2),
  );
  vi.mocked(getNotificationOptOuts).mockResolvedValue(
    failing === 'optOuts'
      ? err(new Error('statement timeout'))
      : ok({ discordDm: [], push: [] }),
  );
  const loadRoute = async (): Promise<ReactNode> => (
    <AuthPromptProvider>
      {await SettingsPage()}
      <SystemMessage />
    </AuthPromptProvider>
  );
  await renderRoute(loadRoute, ErrorPage);
  return userEvent.setup();
};

const account = () =>
  within(screen.getByRole('region', { name: 'アカウント' }));

const discordGroup = () =>
  within(screen.getByRole('region', { name: 'Discord連携' }));

const setUp = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });

describe('アプリ設定を開く', () => {
  it('タブの題名を「アプリ設定」にする', () => {
    expect(metadata.title).toBe('アプリ設定');
  });

  it(
    '未ログインなら、設定の画面の代わりにログインの案内を表示する',
    { meta: { criteria: ['settings.access.guest-login-required'] } },
    async () => {
      await openPage({ isLoggedIn: false });

      expect(
        screen.getByText('アプリ設定を開くにはログインが必要です'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: /ログイン/ })).toBeVisible();
      expect(screen.queryByRole('switch')).toBeNull();
      expect(getCurrentUser).not.toHaveBeenCalled();
    },
  );

  it(
    '認証か自分の設定の取得に失敗すると、ログインを促さずに、失敗したことと再試行を表示する',
    {
      meta: {
        criteria: ['settings.view.load-error'],
        commonEvidence: ['app-settings-page-failure'],
      },
    },
    () =>
      forEachCase(['auth', 'user', 'optOuts'] as const, async (failing) => {
        await openPage({ failing });

        expect(screen.getByRole('alert')).toHaveTextContent(
          'アプリ設定を取得できませんでした',
        );
        expect(screen.queryByText(/statement|Unavailable/)).toBeNull();
        expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
        expect(screen.queryByRole('switch')).toBeNull();
        expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      }),
  );

  it(
    'エラー画面は、原因を出さずに失敗したことを知らせ、「再試行」でサーバーから取り直す',
    { meta: { commonEvidence: ['app-settings-retry'] } },
    async () => {
      const retry = vi.fn();
      render(
        <ErrorPage
          error={new Error('connection to 10.0.0.5 failed')}
          retry={retry}
        />,
      );

      expect(screen.getByRole('alert')).toHaveTextContent(
        'アプリ設定を取得できませんでした',
      );
      expect(screen.queryByText(/10\.0\.0\.5/)).toBeNull();
      expect(screen.queryByRole('switch')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: '再試行' }));
      expect(retry).toHaveBeenCalledOnce();
    },
  );

  it('テンプレートの数を取得できなくても、数を出さずに設定の画面を表示する', async () => {
    await openPage({ failing: 'templates' });

    expect(
      screen.getByRole('link', { name: 'テンプレートを編集' }),
    ).toBeVisible();
    expect(screen.queryByText(/件$/)).toBeNull();
  });
});

describe('「Discord連携」の節', () => {
  it(
    'DM 通知とチャンネル構成をまとめて出す',
    { meta: { criteria: ['auth.providers.group-contents'] } },
    () =>
      forEachCase(
        [[DISCORD_IDENTITY], [GOOGLE_IDENTITY]],
        async (identities) => {
          await openPage({ identities });

          expect(
            discordGroup()
              .getAllByRole('heading', { level: 3 })
              .map((heading) => heading.textContent),
          ).toEqual(['DM通知', 'チャンネル構成']);
          expect(
            discordGroup().getByRole('switch', { name: 'DM通知' }),
          ).toBeVisible();
        },
      ),
  );

  it(
    '見出しの横に、連携済みなら Discord の表示名、していなければ「連携」を出す',
    { meta: { criteria: ['auth.providers.group-account'] } },
    () =>
      forEachCase(
        [
          [[DISCORD_IDENTITY], 'あかね（Discord）'],
          [[{ ...DISCORD_IDENTITY, identity_data: {} }], '連携済み'],
          [[GOOGLE_IDENTITY], null],
        ] as const,
        async ([identities, accountName]) => {
          await openPage({ identities: [...identities] });

          const button = discordGroup().queryByRole('button', {
            name: 'Discordを連携',
          });
          if (accountName === null) {
            expect(button).toHaveTextContent('連携');
            expect(discordGroup().queryByText('連携済み')).toBeNull();
          } else {
            expect(button).toBeNull();
            expect(discordGroup().getByText(accountName)).toBeVisible();
          }
        },
      ),
  );

  it(
    'Discord を連携していない人も、チャンネル構成の画面へ移れる',
    { meta: { criteria: ['auth.providers.group-channels-unlinked'] } },
    async () => {
      await openPage({ identities: [GOOGLE_IDENTITY] });

      expect(
        discordGroup().getByRole('link', { name: 'テンプレートを編集' }),
      ).toHaveAttribute('href', '/settings/channel-templates');
    },
  );

  it(
    'Discord を連携していない人の DM 通知のスイッチは、保存済みの設定によらずオフで、押しても切り替わらない',
    { meta: { criteria: ['auth.providers.dm-unlinked'] } },
    async () => {
      const user = await openPage({
        identities: [GOOGLE_IDENTITY],
        user: { discordDmEnabled: true },
      });
      const dmSwitch = discordGroup().getByRole('switch', { name: 'DM通知' });
      expect(dmSwitch).not.toBeChecked();
      expect(discordGroup().getAllByRole('switch')).toEqual([dmSwitch]);

      await user.click(dmSwitch);
      await user.keyboard(' ');
      await user.click(discordGroup().getByText('DM通知'));

      expect(dmSwitch).not.toBeChecked();
      expect(updateDiscordDmPreference).not.toHaveBeenCalled();
    },
  );

  it(
    'Discord を連携していない人の DM 通知のスイッチは、押せないことと理由を支援技術に伝える',
    { meta: { criteria: ['auth.providers.dm-unlinked-reason'] } },
    async () => {
      const user = await openPage({ identities: [GOOGLE_IDENTITY] });
      const dmSwitch = discordGroup().getByRole('switch', { name: 'DM通知' });

      expect(dmSwitch).toHaveAttribute('aria-disabled', 'true');
      expect(dmSwitch).toHaveAccessibleDescription('Discordの連携が必要です');
      // 理由まで読めるよう、キーボードで着ける
      await user.click(
        discordGroup().getByRole('button', { name: 'Discordを連携' }),
      );
      await user.tab();
      expect(dmSwitch).toHaveFocus();
    },
  );
});

describe('アカウントの欄', () => {
  it(
    'ログイン方法・権限・登録日を表示する',
    { meta: { criteria: ['settings.view.account'] } },
    async () => {
      await openPage();

      expect(
        account()
          .getAllByRole('term')
          .map((term) => term.textContent),
      ).toEqual(['ログイン方法', '権限', '登録日']);
      const [, role, registeredDate] = account().getAllByRole('definition');
      expect(role).toHaveTextContent('モデレーター');
      expect(registeredDate).toHaveTextContent('2026年4月12日');
    },
  );

  it(
    'Discord と Google の行に、連携済みならアカウント名、していなければ「連携」を出す',
    { meta: { criteria: ['auth.providers.link-list'] } },
    () =>
      forEachCase(
        [
          [
            [DISCORD_IDENTITY, GOOGLE_IDENTITY],
            ['Discordあかね（Discord）', 'Googleakane@example.com'],
          ],
          [[DISCORD_IDENTITY], ['Discordあかね（Discord）', 'Google連携']],
          [[GOOGLE_IDENTITY], ['Discord連携', 'Googleakane@example.com']],
          [
            [
              { ...DISCORD_IDENTITY, identity_data: {} },
              { ...GOOGLE_IDENTITY, identity_data: {} },
            ],
            ['Discord連携済み', 'Google連携済み'],
          ],
        ] as const,
        async ([identities, rows]) => {
          await openPage({ identities: [...identities] });

          const items = account().getAllByRole('listitem');
          expect(items.map((item) => item.textContent)).toEqual(rows);
          for (const [index, provider] of ['Discord', 'Google'].entries())
            expect(
              account().queryAllByRole('button', {
                name: `${provider}を連携`,
              }),
            ).toHaveLength(rows[index] === `${provider}連携` ? 1 : 0);
        },
      ),
  );

  it(
    'アカウントの欄の「退会する」を押すと、退会の確認が開く',
    { meta: { criteria: ['settings.withdrawal.entry'] } },
    async () => {
      vi.mocked(loadWithdrawalSessions).mockResolvedValue(ok([]));
      const user = await openPage();

      await user.click(account().getByRole('button', { name: '退会する' }));

      expect(
        await screen.findByRole('alertdialog', { name: '退会しますか？' }),
      ).toBeVisible();
    },
  );

  it(
    'ログアウトに失敗すると、アプリ設定に留まって知らせ、もう一度押せる',
    {
      meta: {
        criteria: [
          'settings.account.logout-failed-message',
          'settings.account.logout-no-answer',
        ],
      },
    },
    async () => {
      vi.mocked(logout).mockResolvedValue(
        err({ message: 'ログアウトできませんでした' }),
      );
      const user = await openPage();
      const button = account().getByRole('button', { name: 'ログアウト' });

      await user.click(button);

      expect(
        await screen.findByText('ログアウトできませんでした'),
      ).toBeVisible();
      expect(
        screen.getByRole('heading', { level: 1, name: 'アプリ設定' }),
      ).toBeVisible();
      const retry = Promise.withResolvers<never>();
      vi.mocked(logout).mockClear().mockReturnValue(retry.promise);
      await user.click(button);
      await waitFor(() =>
        expect(screen.queryByText('ログアウトできませんでした')).toBeNull(),
      );
      await act(async () => retry.reject(new Error('Failed to fetch')));
      expect(
        await screen.findByText(
          'サーバーに接続できず、ログアウトできたか確認できませんでした',
        ),
      ).toBeVisible();
      await waitFor(() =>
        expect(button).not.toHaveAttribute('aria-disabled', 'true'),
      );
    },
  );
});

it(
  'アカウントの欄の下に、利用規約とプライバシーポリシーへのリンクを表示する',
  { meta: { criteria: ['terms.entry.settings', 'privacy.entry.settings'] } },
  async () => {
    await openPage();

    const heading = screen.getByRole('heading', { name: 'アカウント' });
    for (const [name, href] of [
      ['利用規約', '/terms'],
      ['プライバシーポリシー', '/privacy'],
    ] as const) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(
        heading.compareDocumentPosition(link) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  },
);
