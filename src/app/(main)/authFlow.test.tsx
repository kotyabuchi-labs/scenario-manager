import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LandingPage } from '../_components/landing';
import MainLayout from './layout';
import ProfilePage from './profile/page';
import SettingsPage from './settings/page';
import UserProfilePage from './users/[id]/page';

import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { GET as authCallback } from '@/app/(auth)/auth/callback/route';
import {
  AuthPromptProvider,
  LoginRequired,
} from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AuthProvider } from '@/context';
import {
  AUTH_FLOW_COOKIE_NAME,
  parseAuthFlow,
  saveAuthFlow,
} from '@/lib/authFlow';
import {
  AUTH_FLOW_ID_KEY,
  AUTH_RETURN_TO_KEY,
  AUTH_STARTED_AT_KEY,
} from '@/lib/authReturnTo';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';
import { ok } from '@/types/result';

import type { ReactElement } from 'react';
import type { Database } from '@/db/types';

/**
 * ログインの入口から、認証のコールバック・戻り先・初回の登録までを、画面の外枠ごとつなげて確かめる。
 * 差し替えるのは Supabase・Discord・Google・R2 と、Next.js の画面の移動だけ。
 */

type UserRow = Pick<
  Database['public']['Tables']['users']['Row'],
  | 'user_id'
  | 'user_name'
  | 'discord_account_id'
  | 'nickname'
  | 'image'
  | 'role'
  | 'discord_dm_answered_at'
  | 'discord_dm_enabled'
  | 'bio'
  | 'created_at'
>;

type RegisterParams = Pick<
  Database['public']['Functions']['register_current_user']['Args'],
  'p_user_id' | 'p_user_name' | 'p_nickname' | 'p_image'
>;

// 画面を何度か開き直すので、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 60_000 });

const USER_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const OLD_HASH = '0'.repeat(32);
const NEW_HASH = 'a'.repeat(32);
const discordAvatarUrl = (hash: string) =>
  `https://cdn.discordapp.com/avatars/100/${hash}.png`;
const avatarPath = (userId: string, hash: string) =>
  `/api/avatars/${userId}/${hash}.png`;
const ANSWERED_AT = '2026-12-24T00:00:00Z';
/** この流れでは変わらない列 */
const REGISTERED_FIELDS = {
  bio: null,
  discord_dm_enabled: false,
  created_at: '2026-10-31T15:00:00+00:00',
} as const satisfies Partial<UserRow>;
const PC_WIDTH = 1280;
const PHONE_WIDTH = 390;
const AUTHORIZE_URL = 'https://auth.example/authorize';

const {
  authListeners,
  bucket,
  cookieJar,
  linkIdentity,
  reloadPage,
  router,
  server,
  signInWithOAuth,
} = vi.hoisted(() => ({
  /** ブラウザーが持つ Cookie。コールバックが残し、共通の外枠が読む */
  cookieJar: new Map<string, string>(),
  bucket: { put: vi.fn(), delete: vi.fn() },
  router: { push: vi.fn(), refresh: vi.fn() },
  reloadPage: vi.fn(),
  signInWithOAuth: vi.fn(),
  linkIdentity: vi.fn(),
  /** 認証サーバーと users テーブルの代わり */
  server: {
    isSignedIn: false,
    /** 利用者につながっているログイン方法。最後が、いちばん新しくログインに使った方法 */
    providers: ['discord'] as LoginProvider[],
    /** 登録を終えていない本人の認証の記録を消した */
    isDiscarded: false,
    discordAvatarUrl: null as string | null,
    row: null as UserRow | null,
    /** 問い合わせを失敗させる相手 */
    failing: null as
      | 'auth'
      | 'users'
      | 'update'
      | 'exchange'
      | 'discard'
      | 'signOut'
      | 'sync'
      | null,
  },
  /** 画面を開いたあとの、認証状態の変化を受け取る関数 */
  authListeners: new Set<(event: string) => void>(),
}));

const GOOGLE_EMAIL = 'akane@example.com';
/** ログイン方法ごとに、認証先から届く利用者の情報 */
const buildIdentityData = (provider: LoginProvider) =>
  provider === 'discord'
    ? {
        avatar_url: server.discordAvatarUrl,
        full_name: 'haruka',
        custom_claims: { global_name: 'はるか' },
      }
    : {
        avatar_url: 'https://lh3.googleusercontent.com/a/photo',
        full_name: '山田 茜',
        email: GOOGLE_EMAIL,
      };

const buildClient = () => ({
  auth: {
    signInWithOAuth,
    linkIdentity,
    exchangeCodeForSession: async () => {
      if (server.failing === 'exchange')
        return { error: new Error('invalid flow state') };
      server.isSignedIn = true;
      return { error: null };
    },
    getUser: async () => ({
      data: {
        user:
          server.isSignedIn && server.failing !== 'auth'
            ? {
                id: 'auth-1',
                email: GOOGLE_EMAIL,
                identities: server.providers.map((provider) => ({
                  provider,
                  id: provider === 'discord' ? '100' : 'google-1',
                  identity_data: buildIdentityData(provider),
                })),
                // 最後に使った方法の値で上書きされる
                user_metadata: buildIdentityData(
                  server.providers.at(-1) ?? 'discord',
                ),
              }
            : null,
      },
      error: server.failing === 'auth' ? new Error('fetch failed') : null,
    }),
    signOut: async () => {
      if (server.failing === 'signOut')
        return { error: new Error('fetch failed') };
      server.isSignedIn = false;
      return { error: null };
    },
    onAuthStateChange: (listener: (event: string) => void) => {
      authListeners.add(listener);
      return {
        data: {
          subscription: { unsubscribe: () => authListeners.delete(listener) },
        },
      };
    },
  },
  rpc: (name: string, params?: RegisterParams) => {
    if (name === 'register_current_user') {
      server.row = {
        ...REGISTERED_FIELDS,
        user_id: params?.p_user_id ?? '',
        user_name: params?.p_user_name ?? '',
        discord_account_id: server.providers.includes('discord') ? '100' : null,
        nickname: params?.p_nickname ?? '',
        image: params?.p_image ?? null,
        role: 'MEMBER',
        discord_dm_answered_at: ANSWERED_AT,
      };
      return Promise.resolve({ error: null });
    }
    if (name === 'record_current_user_login')
      return Promise.resolve({ error: null });
    if (name === 'answer_current_user_discord_dm') {
      if (!isNil(server.row))
        server.row = { ...server.row, discord_dm_answered_at: ANSWERED_AT };
      return Promise.resolve({ data: true, error: null });
    }
    if (name === 'sync_current_user_discord_account') {
      if (server.failing === 'sync')
        return Promise.resolve({ error: { message: 'db', code: '23505' } });
      if (!isNil(server.row))
        server.row = { ...server.row, discord_account_id: '100' };
      return Promise.resolve({ error: null });
    }
    if (name === 'discard_current_unregistered_account') {
      if (server.failing === 'discard')
        return Promise.resolve({ error: { message: 'db', code: '57014' } });
      server.isDiscarded = true;
      return Promise.resolve({ error: null });
    }
    const currentUser = {
      maybeSingle: async () =>
        server.failing === 'users'
          ? { data: null, error: { message: 'db', code: '57014' } }
          : { data: server.isSignedIn ? server.row : null, error: null },
    };
    return { ...currentUser, select: () => currentUser };
  },
  from: () => ({
    update: (values: Partial<UserRow>) => ({
      eq: async () => {
        if (server.failing === 'update')
          return { error: { message: 'db', code: '57014' } };
        if (!isNil(server.row)) server.row = { ...server.row, ...values };
        return { error: null };
      },
    }),
  }),
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: () => buildClient(),
  createDbClient: () => buildClient(),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => buildClient(),
}));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: vi.fn(), warn: vi.fn() }),
}));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { SCENARIO_IMAGES: bucket } }),
}));
vi.mock('./users/[id]/adapter', () => ({
  getUserByPageId: async (pageId: string) => {
    const row = server.row;
    return ok(
      isNil(row) || pageId !== `@${row.user_name}`
        ? null
        : {
            userId: row.user_id,
            userName: row.user_name,
            nickname: row.nickname,
            bio: null,
            image: row.image,
            createdAt: '2026-10-31T15:00:00+00:00',
            lastloginAt: null,
          },
    );
  },
  getHostedRecruitments: async () => ok([]),
  getUserPlayRecords: async () => ok({ records: [], isLimited: false }),
  getCompletedPlays: async () => ok([]),
  getUserReviews: async () => ok([]),
}));
vi.mock('./settings/adapter', () => ({
  getNotificationOptOuts: async () => ok({ discordDm: [], push: [] }),
}));
vi.mock('./settings/channel-templates/adapter', () => ({
  countOwnChannelTemplates: async () => ok(2),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [
      ...readBrowserCookies().map(([name, value]) => ({ name, value })),
      ...[...cookieJar].map(([name, value]) => ({ name, value })),
    ],
    get: (name: string) => {
      const value =
        cookieJar.get(name) ??
        readBrowserCookies().find(([key]) => key === name)?.[1];
      return isNil(value) ? undefined : { name, value };
    },
    delete: (name: string) => {
      cookieJar.delete(name);
      expireBrowserCookie(name);
    },
    set: ({ name, value }: { name: string; value: string }) =>
      cookieJar.set(name, value),
  }),
}));
vi.mock('@/lib/reloadPage', () => ({ reloadPage }));
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => router,
}));

/** 画面が document.cookie で残した Cookie */
const readBrowserCookies = () =>
  document.cookie.split('; ').map((pair) => {
    const [name = '', value = ''] = pair.split('=');
    return [name, decodeURIComponent(value)] as const;
  });
const expireBrowserCookie = (name: string) => {
  // biome-ignore lint/suspicious/noDocumentCookie: サーバーが Cookie を消す代わり
  document.cookie = `${name}=; Path=/; Max-Age=0`;
};

/** 認証を開いている別ウィンドウ */
const loginPopup = { closed: false, close: vi.fn() };

const discordCdn = vi.fn<() => Promise<Response>>();

/** サーバーで描く画面の中身の代わり。登録済みかどうかで内容が変わる */
const readPage = () => (
  <p>{isNil(server.row) ? '登録前の内容' : `${server.row.nickname}の内容`}</p>
);

const loadPageContent = async () => {
  if (window.location.pathname === '/profile') return ProfilePage();
  if (window.location.pathname === '/settings') return SettingsPage();
  return readPage();
};

/**
 * URL の画面を開く。Next.js と同じく、移動だけでは共通の外枠を読み直さず、
 * 表示の取り直し（refresh）でサーバーから読み直す。
 */
const openPage = async (url: string) => {
  window.history.replaceState(null, '', url);
  const Wrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  const load = async (): Promise<ReactElement> => (
    <JotaiProvider>
      <SystemMessage />
      {window.location.pathname === '/' ? (
        <LandingPage isAuthenticated={server.isSignedIn} />
      ) : (
        await MainLayout({
          children: await loadPageContent(),
        })
      )}
    </JotaiProvider>
  );
  const { rerender } = render(await load(), { wrapper: Wrapper });
  let reloading = Promise.resolve();
  const reload = () => {
    reloading = reloading.then(async () => rerender(await load()));
  };
  router.push.mockImplementation((href: string) => {
    window.history.pushState(null, '', href);
  });
  router.refresh.mockImplementation(reload);
  return userEvent.setup();
};

/** 認証を終えて、アプリのコールバックに戻ってきたところの HTML を動かす。 */
const returnFromAuth = async (query = 'code=code') => {
  const isPopup = readBrowserCookies().some(
    ([name, value]) =>
      name === AUTH_FLOW_COOKIE_NAME && parseAuthFlow(value)?.isPopup === true,
  );
  const response = await authCallback(
    new Request(`http://localhost:3000/auth/callback?${query}`),
  );
  const page = new DOMParser().parseFromString(
    await response.text(),
    'text/html',
  );
  const script = page.querySelector('script')?.textContent;
  if (isNil(script)) throw new Error('コールバックのスクリプトがありません');
  const callbackWindow = {
    // 認証先のページを通ると、ウィンドウの名前は残らないことがある
    name: '',
    document: page,
    close: vi.fn(() => {
      loginPopup.closed = true;
    }),
    location: { replace: vi.fn<(url: string) => void>() },
    sessionStorage: window.sessionStorage,
    localStorage: window.localStorage,
  };
  // 別ウィンドウの結果は遅れて届くので、同じチャンネルで受け取るまで待つ
  const channel = new BroadcastChannel('auth');
  const delivered = isPopup
    ? new Promise<void>((resolve) => {
        channel.onmessage = () => resolve();
      })
    : Promise.resolve();
  await act(async () => {
    new Function('window', script)(callbackWindow);
    await delivered;
  });
  channel.close();
  return callbackWindow;
};

/** 画面の操作を通さずに、いまの画面から認証を始めたことにする。 */
const pretendStarted = (isPopup: boolean) => {
  const flow = {
    id: 'flow-1',
    provider: 'discord',
    isPopup,
    linkFrom: null,
  } as const;
  window.sessionStorage.setItem(AUTH_FLOW_ID_KEY, flow.id);
  window.sessionStorage.setItem(AUTH_STARTED_AT_KEY, currentUrl());
  saveAuthFlow(flow);
};

/** いまの画面から始めた認証を、別ウィンドウで終える。 */
const completeLogin = () => {
  pretendStarted(true);
  return returnFromAuth();
};

const register = (
  image: string | null = null,
  answeredAt: string | null = ANSWERED_AT,
) => {
  server.row = {
    ...REGISTERED_FIELDS,
    user_id: USER_ID,
    user_name: 'haruka',
    discord_account_id: '100',
    nickname: 'はるか',
    image,
    role: 'MEMBER',
    discord_dm_answered_at: answeredAt,
  };
};
const signIn = () => {
  server.isSignedIn = true;
};

const currentUrl = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;
const signupDialog = () =>
  screen.queryByRole('dialog', { name: 'プロフィール設定' });
const authPrompt = () =>
  screen.queryByRole('dialog', { name: 'ログイン / 新規登録' });
const loginProgress = () =>
  screen.queryByRole('dialog', { name: /でログイン中$/ });
/** PC とスマホのヘッダー（出し分けは CSS なので、jsdom には両方ある） */
const headers = () => screen.getAllByRole('banner');
const userMenu = (nickname = 'はるか') =>
  screen.findByRole('button', { name: `ユーザーメニュー: ${nickname}` });
/** スマホのヘッダーはマイページのリンク、PC のヘッダーはユーザーメニューに、自分のアイコンが出る */
const headerImages = () =>
  headers().map((header) => {
    const entry =
      within(header).queryByRole('link', { name: 'マイページ' }) ??
      within(header).getByRole('button', { name: 'ユーザーメニュー: はるか' });
    const src = entry.querySelector('img')?.src;
    // next/image は onError を渡すと src を絶対 URL に書き直すので、パスで比べる
    return isNil(src) ? null : new URL(src).pathname;
  });

/** 開いた案内で Discord を選び、認証を始める */
const continueWithDiscord = async (
  user: ReturnType<typeof userEvent.setup>,
) => {
  signInWithOAuth.mockClear();
  await user.click(
    await screen.findByRole('button', { name: 'Discordで続ける' }),
  );
  await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledOnce());
};

/** ランディングから認証を始める */
const startLoginFromLanding = async () => {
  const user = await openPage('/');
  await user.click(screen.getByRole('button', { name: 'ログイン' }));
  await continueWithDiscord(user);
};

/** ログインの要る操作を選び、ログインの案内を開く */
const openAuthPrompt = async (url = '/scenarios') => {
  const user = await openPage(url);
  const [entry] = screen.getAllByRole('link', { name: 'ホーム' });
  if (isNil(entry)) throw new Error('ホームのリンクがありません');
  await user.click(entry);
  await screen.findByRole('dialog', { name: 'ログイン / 新規登録' });
  return user;
};

const completeSignup = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole('dialog', { name: 'プロフィール設定' });
  await user.click(screen.getByRole('button', { name: '次へ' }));
  await user.click(await screen.findByRole('button', { name: 'スキップ' }));
  await user.click(await screen.findByRole('button', { name: '受け取らない' }));
  await user.click(await screen.findByRole('button', { name: 'はじめる' }));
};

beforeEach(() => {
  mockVisibleClientRects();
  Object.assign(server, {
    isSignedIn: false,
    providers: ['discord'],
    isDiscarded: false,
    discordAvatarUrl: null,
    row: null,
    failing: null,
  });
  authListeners.clear();
  cookieJar.clear();
  expireBrowserCookie(AUTH_FLOW_COOKIE_NAME);
  window.sessionStorage.clear();
  window.localStorage.clear();
  for (const start of [signInWithOAuth, linkIdentity])
    start.mockResolvedValue({ data: { url: AUTHORIZE_URL }, error: null });
  vi.spyOn(window, 'open').mockImplementation(() => {
    loginPopup.closed = false;
    // 別ウィンドウのうち、アプリが使うのは閉じたかと閉じる操作だけ
    return loginPopup as unknown as Window;
  });
  vi.stubGlobal('innerWidth', PC_WIDTH);
  discordCdn.mockImplementation(
    async () =>
      new Response(new Uint8Array([1]), {
        headers: { 'content-type': 'image/png' },
      }),
  );
  vi.stubGlobal('fetch', async (input: string | URL) =>
    String(input).startsWith('https://cdn.discordapp.com/')
      ? discordCdn()
      : Response.json({ unreadCount: 0, latest: [] }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

const expectAuthStarted = (provider: LoginProvider) => {
  expect(signInWithOAuth).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      provider,
      options: expect.objectContaining({
        redirectTo: `${window.location.origin}/auth/callback`,
      }),
    }),
  );
  expect(window.open).toHaveBeenCalledExactlyOnceWith(
    AUTHORIZE_URL,
    expect.any(String),
    expect.any(String),
  );
};

describe('ログインの入口', () => {
  it(
    '未ログインの人がヘッダーかクイック操作の「ログイン」を押すと、認証を始めずにログインの案内を開く',
    { meta: { criteria: ['auth.providers.login-header-opens-choices'] } },
    async () => {
      const user = await openPage('/scenarios');
      expect(headers()).toHaveLength(2);
      const quickActions = screen.getAllByRole('button', {
        name: 'メニューを開く',
      });
      // PC とスマホ
      expect(quickActions).toHaveLength(2);
      const openFromQuickAction = async (menu: HTMLElement) => {
        await user.click(menu);
        return screen.findByRole('region', { name: 'クイック操作' });
      };

      for (const open of [
        ...headers().map((header) => async () => header),
        ...quickActions.map((menu) => () => openFromQuickAction(menu)),
      ]) {
        await user.click(
          within(await open()).getByRole('button', { name: 'ログイン' }),
        );

        const prompt = within(
          await screen.findByRole('dialog', { name: 'ログイン / 新規登録' }),
        );
        expect(
          prompt.getByRole('button', { name: 'Googleで続ける' }),
        ).toBeVisible();
        expect(signInWithOAuth).not.toHaveBeenCalled();
        await user.click(prompt.getByRole('button', { name: '閉じる' }));
        await waitFor(() => expect(authPrompt()).toBeNull());
      }
    },
  );

  it(
    '未ログインの人がランディングの「ログイン」か「はじめる」を押すと、ログインの案内を開く',
    { meta: { criteria: ['auth.providers.login-landing-opens-choices'] } },
    async () => {
      const user = await openPage('/');
      const entries = screen.getAllByRole('button', {
        name: /^(ログイン|はじめる)$/,
      });
      expect(entries).toHaveLength(3);

      for (const entry of entries) {
        await user.click(entry);
        const prompt = within(
          await screen.findByRole('dialog', { name: 'ログイン / 新規登録' }),
        );
        expect(signInWithOAuth).not.toHaveBeenCalled();
        await user.click(prompt.getByRole('button', { name: '閉じる' }));
        await waitFor(() => expect(authPrompt()).toBeNull());
      }
    },
  );

  it(
    '登録済みの人のヘッダーには、ログインのボタンの代わりに自分のアイコンとユーザーメニューを出す',
    { meta: { criteria: ['auth.login.header-signed-in'] } },
    async () => {
      const image = avatarPath(USER_ID, OLD_HASH);
      register(image);
      signIn();

      const user = await openPage('/scenarios');

      expect(screen.queryByRole('button', { name: 'ログイン' })).toBeNull();
      expect(headerImages()).toEqual([image, image]);
      await user.click(await userMenu());
      expect(
        await screen.findByRole('menuitem', { name: 'プロフィール設定' }),
      ).toBeVisible();
    },
  );

  it(
    '未ログインの人がログインの要る操作を選ぶと、その場でログインの案内を出す',
    { meta: { criteria: ['auth.login.required-prompt'] } },
    async () => {
      const user = await openPage('/scenarios');
      const entries = screen.getAllByRole('link', { name: 'ホーム' });
      // サイドメニュー・ヘッダー・スマホの下のナビ
      expect(entries).toHaveLength(3);

      for (const entry of entries) {
        expect(authPrompt()).toBeNull();
        await user.click(entry);

        const prompt = await screen.findByRole('dialog', {
          name: 'ログイン / 新規登録',
        });
        // 説明との結び付けは、開いたあとに付く
        await waitFor(() =>
          expect(prompt).toHaveAccessibleDescription(
            'ホームを見るにはログインが必要です。',
          ),
        );
        expect(currentUrl()).toBe('/scenarios');
        await user.click(
          within(prompt).getByRole('button', { name: '閉じる' }),
        );
        await waitFor(() => expect(authPrompt()).toBeNull());
      }
    },
  );

  it(
    'ログインの案内の「Discordで続ける」で、Discord の認証が始まる',
    { meta: { criteria: ['auth.login.prompt-continue'] } },
    async () => {
      const user = await openAuthPrompt();
      expect(signInWithOAuth).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Discordで続ける' }));

      await waitFor(() => expectAuthStarted('discord'));
    },
  );

  it(
    'ログインの案内の「Googleで続ける」で、Google の認証が始まる',
    { meta: { criteria: ['auth.providers.login-google'] } },
    async () => {
      const user = await openAuthPrompt();

      await user.click(screen.getByRole('button', { name: 'Googleで続ける' }));

      await waitFor(() => expectAuthStarted('google'));
    },
  );

  it(
    'PC で認証している間の表示に、選んだログイン方法の名前を出す',
    { meta: { criteria: ['auth.providers.login-progress-name'] } },
    async () => {
      for (const name of ['Discord', 'Google']) {
        const user = await openAuthPrompt();
        await user.click(
          screen.getByRole('button', { name: `${name}で続ける` }),
        );

        expect(
          await screen.findByRole('dialog', { name: `${name}でログイン中` }),
        ).toBeVisible();
        cleanup();
      }
    },
  );

  it(
    'ログインの案内は×か Escape で閉じ、認証を始めずに元の画面を使える',
    { meta: { criteria: ['auth.providers.login-close'] } },
    async () => {
      for (const way of ['×', 'Escape']) {
        const user = await openAuthPrompt();

        if (way === 'Escape') await user.keyboard('{Escape}');
        else await closeLoginPrompt(user);

        await waitFor(() => expect(authPrompt(), way).toBeNull());
        expect(signInWithOAuth, way).not.toHaveBeenCalled();
        expect(currentUrl(), way).toBe('/scenarios');
        // 案内を閉じたあとは、画面の操作を受け付ける
        const [entry] = screen.getAllByRole('link', { name: 'ホーム' });
        if (isNil(entry)) throw new Error('ホームのリンクがありません');
        await user.click(entry);
        await waitFor(() => expect(authPrompt(), way).toBeVisible());
        cleanup();
      }
    },
  );

  it(
    '未ログインの人には、プロフィール登録と DM 通知の確認を出さない',
    { meta: { criteria: ['auth.access.guest-no-onboarding'] } },
    async () => {
      await openPage('/scenarios');

      expect(await screen.findByText('登録前の内容')).toBeVisible();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );
});

describe('認証のあと', () => {
  it(
    'ランディングからログインすると、ホームへ移る',
    { meta: { criteria: ['auth.return.default-home'] } },
    async () => {
      register();
      await startLoginFromLanding();

      // PC は別ウィンドウで認証し、元のウィンドウが移る
      const popup = await returnFromAuth();
      expect(popup.close).toHaveBeenCalledOnce();
      await waitFor(() => expect(currentUrl()).toBe('/home'));
      expect(await userMenu()).toBeInTheDocument();

      // スマホは同じタブで認証し、そのタブが移る
      cleanup();
      server.isSignedIn = false;
      vi.stubGlobal('innerWidth', PHONE_WIDTH);
      await startLoginFromLanding();
      const tab = await returnFromAuth();
      expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith('/home');
    },
  );

  it(
    '戻り先にアプリの外の URL や認証の URL が入っていても、ホームへ移る',
    { meta: { criteria: ['auth.return.reject-external'] } },
    async () => {
      register();
      await openPage('/scenarios');

      for (const returnTo of [
        'https://outside.example/',
        '//outside.example',
        '/\\outside.example',
        '/auth/callback?code=used',
      ]) {
        window.history.replaceState(null, '', '/scenarios');
        window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, returnTo);
        await completeLogin();
        await waitFor(() => expect(currentUrl(), returnTo).toBe('/home'));

        pretendStarted(false);
        window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, returnTo);
        const tab = await returnFromAuth();
        expect(tab.location.replace, returnTo).toHaveBeenCalledExactlyOnceWith(
          '/home',
        );

        // キャンセル・失敗で戻る画面も、アプリの中に限る
        for (const query of ['error=access_denied', 'error=server_error']) {
          pretendStarted(false);
          window.sessionStorage.setItem(AUTH_STARTED_AT_KEY, returnTo);
          const failedTab = await returnFromAuth(query);
          expect(
            failedTab.location.replace,
            returnTo,
          ).toHaveBeenCalledExactlyOnceWith('/home');
        }
      }
    },
  );

  it(
    '登録済みの人が認証から戻ると、プロフィール登録を出さずにログイン済みの画面になる',
    { meta: { criteria: ['auth.return.registered'] } },
    async () => {
      register();
      await openPage('/scenarios');

      await completeLogin();

      expect(await userMenu()).toBeInTheDocument();
      expect(screen.getByText('おかえりなさい、はるかさん')).toBeVisible();
      expect(signupDialog()).toBeNull();
    },
  );

  it('DM通知に未回答の登録済みの人には、ログインしたままでは尋ねず、認証から戻ると尋ねる', async () => {
    register(null, null);
    signIn();
    await openPage('/scenarios');
    expect(screen.queryByRole('dialog')).toBeNull();

    await completeLogin();

    expect(
      await screen.findByRole('dialog', { name: 'Discordの通知' }),
    ).toBeInTheDocument();
  });

  it(
    'まだ登録していない人が認証から戻ると、プロフィール登録が自動で開く',
    { meta: { criteria: ['auth.signup.open#return'] } },
    async () => {
      await openPage('/scenarios');
      expect(signupDialog()).toBeNull();

      await completeLogin();

      expect(
        await screen.findByRole('dialog', { name: 'プロフィール設定' }),
      ).toBeVisible();
    },
  );

  it(
    '登録を終えていない人がプライバシーポリシーを開くと、登録のダイアログを重ねずに読める',
    {
      meta: {
        criteria: [
          'auth.signup.open#privacy',
          'privacy.entry.unregistered-read',
        ],
      },
    },
    async () => {
      signIn();
      await openPage('/privacy');

      expect(screen.getByText('登録前の内容')).toBeVisible();
      expect(signupDialog()).toBeNull();
    },
  );

  it(
    '登録を終えていない人が利用規約を開くと、登録のダイアログを重ねずに読める',
    {
      meta: {
        criteria: ['auth.signup.open#terms', 'terms.entry.unregistered-read'],
      },
    },
    async () => {
      signIn();
      await openPage('/terms');

      expect(screen.getByText('登録前の内容')).toBeVisible();
      expect(signupDialog()).toBeNull();
    },
  );

  it(
    '登録を終えて「はじめる」を押すと、閉じて、戻ったページが登録後の内容に変わる',
    { meta: { criteria: ['auth.signup.finish'] } },
    async () => {
      signIn();
      const user = await openPage('/sessions?view=list');
      expect(screen.getByText('登録前の内容')).toBeInTheDocument();

      await completeSignup(user);

      await waitFor(() => expect(signupDialog()).toBeNull());
      expect(await screen.findByText('はるかの内容')).toBeVisible();
      expect(currentUrl()).toBe('/sessions?view=list');
      expect(await userMenu()).toBeVisible();
    },
  );

  it(
    '登録前にプロフィール設定を開くと、同じ URL で登録のダイアログが開き、登録を終えると編集の欄に登録した内容が入っている',
    { meta: { criteria: ['profile.view.unregistered'] } },
    async () => {
      signIn();
      const user = await openPage('/profile?from=menu#notification');
      expect(
        await screen.findByRole('dialog', { name: 'プロフィール設定' }),
      ).toBeVisible();
      expect(
        screen.queryByRole('form', {
          name: 'プロフィールを編集',
          hidden: true,
        }),
      ).toBeNull();

      await completeSignup(user);

      const form = within(
        await screen.findByRole('form', { name: 'プロフィールを編集' }),
      );
      expect(form.getByRole('textbox', { name: /^表示名/ })).toHaveValue(
        'はるか',
      );
      expect(form.getByRole('textbox', { name: /^ユーザーID/ })).toHaveValue(
        'haruka',
      );
      expect(currentUrl()).toBe('/profile?from=menu#notification');
    },
  );

  /** Google で登録を終え、画面を取り直したところまで進める */
  const signUpWithGoogle = async () => {
    server.providers = ['google'];
    signIn();
    const user = await openPage('/scenarios');
    const dialog = within(
      await screen.findByRole('dialog', { name: 'プロフィール設定' }),
    );
    expect(dialog.getByText(GOOGLE_EMAIL)).toBeVisible();
    await user.type(
      dialog.getByRole('textbox', { name: /^ユーザーID/ }),
      'akane',
    );
    await user.type(dialog.getByRole('textbox', { name: /^表示名/ }), '茜');
    await user.click(dialog.getByRole('button', { name: '次へ' }));
    await user.click(await screen.findByRole('button', { name: '登録する' }));
    await user.click(await screen.findByRole('button', { name: 'はじめる' }));
    await waitFor(() => expect(signupDialog()).toBeNull());
    return user;
  };

  it(
    'Discord を連携していない人がログインしても、DM 通知の確認は開かない',
    { meta: { criteria: ['auth.providers.dm-no-prompt-unlinked'] } },
    async () => {
      await signUpWithGoogle();
      expect(await screen.findByText('茜の内容')).toBeVisible();
      expect(screen.queryByRole('dialog')).toBeNull();

      cleanup();
      await openPage('/scenarios');
      expect(await userMenu('茜')).toBeVisible();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it(
    '「別の方法でログイン」を押すと、ログインしていない状態に戻り、ログインの案内が開く',
    { meta: { criteria: ['auth.providers.signup-restart'] } },
    async () => {
      for (const provider of ['discord', 'google'] as const) {
        server.providers = [provider];
        server.isDiscarded = false;
        signIn();
        const user = await openPage('/sessions?view=list');
        await screen.findByRole('dialog', { name: 'プロフィール設定' });

        await user.click(
          screen.getByRole('button', { name: '別の方法でログイン' }),
        );

        expect(
          await screen.findByRole('dialog', { name: 'ログイン / 新規登録' }),
        ).toBeVisible();
        await waitFor(() => expect(signupDialog()).toBeNull());
        expect(server.isDiscarded).toBe(true);
        expect(server.isSignedIn).toBe(false);
        expect(currentUrl()).toBe('/sessions?view=list');
        cleanup();
      }
    },
  );

  /** 表示名を Discord の名前から変えて登録を終える。画面の取り直しは終わらせない。 */
  const signUpAsAkari = async () => {
    signIn();
    const user = await openPage('/scenarios');
    router.refresh.mockImplementation(() => {});
    const nickname = await screen.findByRole('textbox', { name: /表示名/ });
    await user.clear(nickname);
    await user.type(nickname, 'あかり');
    await completeSignup(user);
    await waitFor(() => expect(signupDialog()).toBeNull());
    return user;
  };

  it(
    '登録を終えて「はじめる」を押すと、画面の取り直しを待たずに、登録で入れた表示名がヘッダーに出る',
    { meta: { criteria: ['profile.signup.after-complete'] } },
    async () => {
      const user = await signUpAsAkari();

      await user.click(
        await screen.findByRole('button', { name: 'ユーザーメニュー: あかり' }),
      );
      expect(await screen.findByText('あかり')).toBeVisible();
    },
  );

  it(
    '登録を終えたあと、画面の取り直しを待たずにマイページを開くと、自分の利用者のページが出る',
    { meta: { criteria: ['profile.signup.after-complete-my-page'] } },
    async () => {
      await signUpAsAkari();

      const links = await screen.findAllByRole('link', { name: 'マイページ' });
      // サイドメニューと、スマホのヘッダーのアバター
      expect(links).toHaveLength(2);
      for (const link of links) {
        const [, id = ''] =
          /^\/users\/(@[^/]+)$/.exec(link.getAttribute('href') ?? '') ?? [];
        const { unmount } = render(
          await UserProfilePage({ params: Promise.resolve({ id }) }),
        );
        expect(
          screen.getByRole('heading', { level: 1, name: 'あかり' }),
        ).toBeVisible();
        unmount();
      }
    },
  );
});

describe('認証を始めた画面への戻り', () => {
  const START = '/scenarios?system=coc&sort=rating#results';
  const LOGIN_FAILURE = 'ログインできませんでした';
  /** Discord の同意画面の「キャンセル」で戻るときの URL */
  const CANCELED =
    'error=access_denied&error_description=The+resource+owner+denied+the+request';

  const startLoginFromHeader = async (
    user: ReturnType<typeof userEvent.setup>,
    header: HTMLElement | undefined,
  ) => {
    if (isNil(header)) throw new Error('ヘッダーがありません');
    await user.click(within(header).getByRole('button', { name: 'ログイン' }));
    await continueWithDiscord(user);
  };
  /** 同じタブで認証から戻った先の画面を開く */
  const followRedirect = async (
    tab: Awaited<ReturnType<typeof returnFromAuth>>,
  ) => {
    const [url] = tab.location.replace.mock.calls[0] ?? [];
    if (isNil(url)) throw new Error('アプリの画面へ移っていません');
    cleanup();
    const user = await openPage(url);
    return { url, user };
  };
  /** もう一度ログインを始められる（未ログインのまま、入口が使える） */
  const expectCanLoginAgain = async (
    user: ReturnType<typeof userEvent.setup>,
  ) => {
    // 別ウィンドウが閉じたことは、少し遅れて分かる
    await waitFor(() => expect(loginProgress()).toBeNull(), { timeout: 3000 });
    await startLoginFromHeader(user, headers()[0]);
  };

  it(
    'ヘッダーかクイック操作から認証すると、検索条件とフラグメントを含めて元の URL に戻る',
    { meta: { criteria: ['auth.return.original-page#header'] } },
    async () => {
      register();
      const startFromQuickActions = async (
        user: ReturnType<typeof userEvent.setup>,
      ) => {
        const [menu] = screen.getAllByRole('button', {
          name: 'メニューを開く',
        });
        if (isNil(menu)) throw new Error('クイック操作がありません');
        await user.click(menu);
        const panel = await screen.findByRole('region', {
          name: 'クイック操作',
        });
        await user.click(
          within(panel).getByRole('button', { name: 'ログイン' }),
        );
        await continueWithDiscord(user);
      };
      const entries = [
        (user: ReturnType<typeof userEvent.setup>) =>
          startLoginFromHeader(user, headers()[0]),
        (user: ReturnType<typeof userEvent.setup>) =>
          startLoginFromHeader(user, headers()[1]),
        startFromQuickActions,
      ];

      for (const start of entries) {
        for (const width of [PC_WIDTH, PHONE_WIDTH]) {
          vi.stubGlobal('innerWidth', width);
          server.isSignedIn = false;
          window.sessionStorage.clear();
          await start(await openPage(START));
          // 認証の間に、別のページへ移っていても戻る
          window.history.replaceState(null, '', '/sessions');

          const returned = await returnFromAuth();

          if (width === PHONE_WIDTH)
            expect(returned.location.replace).toHaveBeenCalledExactlyOnceWith(
              START,
            );
          else await waitFor(() => expect(currentUrl()).toBe(START));
          cleanup();
        }
      }
    },
  );

  /** ログインの案内を開き、「前回」が付いたログイン方法のボタンの名前を返す */
  const lastUsedChoices = async () => {
    server.isSignedIn = false;
    cleanup();
    const user = await openPage(START);
    const [header] = headers();
    if (isNil(header)) throw new Error('ヘッダーがありません');
    await user.click(within(header).getByRole('button', { name: 'ログイン' }));
    const prompt = await screen.findByRole('dialog', {
      name: 'ログイン / 新規登録',
    });
    return within(prompt)
      .getAllByRole('button', { name: /続ける$/ })
      .filter((choice) => within(choice).queryByText('前回'))
      .map((choice) => choice.getAttribute('aria-label') ?? choice.textContent);
  };
  const authenticateWith = async (
    provider: LoginProvider,
    width: number,
    query?: string,
  ) => {
    server.isSignedIn = false;
    cleanup();
    vi.stubGlobal('innerWidth', width);
    signInWithOAuth.mockClear();
    const user = await openAuthPrompt(START);
    await user.click(
      screen.getByRole('button', {
        name: `${LOGIN_PROVIDER_NAMES[provider]}で続ける`,
      }),
    );
    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledOnce());
    await returnFromAuth(query);
  };

  it(
    '最後にログインに成功した方法のボタンにだけ、「前回」と表示する',
    { meta: { criteria: ['auth.providers.login-last-used'] } },
    async () => {
      register();
      for (const width of [PC_WIDTH, PHONE_WIDTH]) {
        await authenticateWith('google', width);
        expect(await lastUsedChoices()).toEqual(['Googleで続ける前回']);
        await authenticateWith('discord', width);
        expect(await lastUsedChoices()).toEqual(['Discordで続ける前回']);
        // 取り消しや失敗では変わらない
        await authenticateWith('google', width, CANCELED);
        await authenticateWith('google', width, 'error=server_error');
        expect(await lastUsedChoices()).toEqual(['Discordで続ける前回']);
      }
      // 名前はボタンの表示のまま、「前回」は補足で伝わる
      expect(
        screen.getByRole('button', { name: 'Discordで続ける' }),
      ).toHaveAccessibleDescription(/前回$/);
    },
  );

  it(
    'ログインに成功したことがなければ、「前回」と表示しない',
    { meta: { criteria: ['auth.providers.login-last-used-none'] } },
    async () => {
      expect(await lastUsedChoices()).toEqual([]);
      await authenticateWith('google', PC_WIDTH, CANCELED);
      expect(await lastUsedChoices()).toEqual([]);
    },
  );

  it(
    'PC で認証している間は、ログイン中と出して後ろの画面を操作させず、終わると操作できる',
    { meta: { criteria: ['auth.login.progress-block'] } },
    async () => {
      register();
      const user = await openPage(START);
      await startLoginFromHeader(user, headers()[0]);

      expect(
        await screen.findByRole('dialog', { name: 'Discordでログイン中' }),
      ).toBeVisible();
      // 後ろの画面は、マウスでも支援技術でも触れない
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'ログイン' })).toBeNull(),
      );
      expect(document.body).toHaveStyle({ pointerEvents: 'none' });

      await returnFromAuth();

      await waitFor(() => expect(loginProgress()).toBeNull());
      await user.click(await userMenu());
      expect(
        await screen.findByRole('menuitem', { name: 'プロフィール設定' }),
      ).toBeVisible();
    },
  );

  it(
    'ログイン中の表示の「キャンセル」かEscapeで、別ウィンドウを閉じて元の画面に戻る',
    { meta: { criteria: ['auth.login.progress-cancel'] } },
    async () => {
      for (const way of ['キャンセル', 'Escape']) {
        loginPopup.close.mockClear();
        const user = await openPage(START);
        await startLoginFromHeader(user, headers()[0]);
        const cancel = await screen.findByRole('button', {
          name: 'キャンセル',
        });

        if (way === 'Escape') await user.keyboard('{Escape}');
        else await user.click(cancel);

        await waitFor(() => expect(loginProgress(), way).toBeNull());
        expect(loginPopup.close, way).toHaveBeenCalledOnce();
        expect(currentUrl(), way).toBe(START);
        expect(screen.queryByText(LOGIN_FAILURE), way).toBeNull();
        await expectCanLoginAgain(user);
        cleanup();
      }
    },
  );

  it(
    '認証の途中で別ウィンドウを閉じると、ログイン中の表示が消え、もう一度始められる',
    { meta: { criteria: ['auth.login.popup-closed'] } },
    async () => {
      const user = await openPage(START);
      await startLoginFromHeader(user, headers()[0]);
      await screen.findByRole('dialog', { name: 'Discordでログイン中' });

      loginPopup.closed = true;

      await waitFor(() => expect(loginProgress()).toBeNull(), {
        timeout: 3000,
      });
      expect(currentUrl()).toBe(START);
      expect(screen.queryByText(LOGIN_FAILURE)).toBeNull();
      await expectCanLoginAgain(user);
    },
  );

  it(
    '認証をキャンセルすると、エラーを出さずに認証を始めた画面へ戻る',
    { meta: { criteria: ['auth.login.cancel'] } },
    async () => {
      // PC は別ウィンドウが閉じ、元の画面はそのまま
      let user = await openPage(START);
      await startLoginFromHeader(user, headers()[0]);
      const popup = await returnFromAuth(CANCELED);
      expect(popup.close).toHaveBeenCalledOnce();
      await waitFor(() => expect(loginProgress()).toBeNull(), {
        timeout: 3000,
      });
      expect(currentUrl()).toBe(START);
      expect(router.push).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
      expect(screen.queryByText(LOGIN_FAILURE)).toBeNull();
      await expectCanLoginAgain(user);

      // スマホは同じタブで、ログインの案内の行き先ではなく案内を出した画面へ戻る
      cleanup();
      vi.stubGlobal('innerWidth', PHONE_WIDTH);
      user = await openAuthPrompt(START);
      await user.click(screen.getByRole('button', { name: 'Discordで続ける' }));
      const { url, user: returnedUser } = await followRedirect(
        await returnFromAuth(CANCELED),
      );
      expect(url).toBe(START);
      expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
      expect(screen.queryByText(LOGIN_FAILURE)).toBeNull();
      await expectCanLoginAgain(returnedUser);

      // ランディングから始めたら、ランディングへ戻る
      cleanup();
      await startLoginFromLanding();
      const tab = await returnFromAuth(CANCELED);
      expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith('/');
    },
  );

  it(
    '認証を始められないか認証の処理に失敗すると、元の画面で1つだけ知らせ、もう一度ログインを始められる',
    {
      meta: {
        criteria: [
          'auth.login.failed-message',
          'common.notice.retry-replaces#login',
        ],
      },
    },
    async () => {
      const expectFailureShown = async (
        user: ReturnType<typeof userEvent.setup>,
        label: string,
      ) => {
        expect(await screen.findByText(LOGIN_FAILURE), label).toBeVisible();
        expect(currentUrl(), label).toBe(START);
        await expectCanLoginAgain(user);
        // やり直すと、前の知らせは消える
        await waitFor(() =>
          expect(screen.queryByText(LOGIN_FAILURE), label).toBeNull(),
        );
        cleanup();
      };

      const failStart = [
        () => signInWithOAuth.mockRejectedValueOnce(new Error('storage')),
        () =>
          signInWithOAuth.mockResolvedValueOnce({
            data: { url: null },
            error: new Error('provider is not enabled'),
          }),
      ];
      for (const width of [PC_WIDTH, PHONE_WIDTH]) {
        for (const [index, fail] of failStart.entries()) {
          vi.stubGlobal('innerWidth', width);
          fail();
          const user = await openPage(START);
          await startLoginFromHeader(user, headers()[0]);
          await screen.findByText(LOGIN_FAILURE);

          // もう一度失敗しても、知らせは1つだけ
          const retry = Promise.withResolvers<never>();
          signInWithOAuth.mockReturnValueOnce(retry.promise);
          await expectCanLoginAgain(user);
          await waitFor(() =>
            expect(screen.queryByText(LOGIN_FAILURE)).toBeNull(),
          );
          await act(async () => retry.reject(new Error('storage')));
          expect(await screen.findAllByText(LOGIN_FAILURE)).toHaveLength(1);
          await expectFailureShown(
            user,
            `認証の開始（幅 ${width}、${index === 0 ? '例外' : 'エラーの値'}）`,
          );
        }
      }

      vi.stubGlobal('innerWidth', PC_WIDTH);
      vi.mocked(window.open).mockReturnValueOnce(null);
      const blockedUser = await openPage(START);
      await startLoginFromHeader(blockedUser, headers()[0]);
      await expectFailureShown(blockedUser, '別ウィンドウを開けない');

      // ログインの案内から始めても、知らせが案内の後ろに隠れない
      vi.mocked(window.open).mockReturnValueOnce(null);
      const promptUser = await openAuthPrompt(START);
      await promptUser.click(
        screen.getByRole('button', { name: 'Discordで続ける' }),
      );
      await waitFor(() => expect(authPrompt()).toBeNull());
      await expectFailureShown(promptUser, 'ログインの案内');

      const failures = [
        { label: '認証コードの引き換え', query: 'code=code' },
        { label: 'Discord の障害', query: 'error=server_error' },
        {
          label: 'キャンセルではない拒否',
          query: 'error=access_denied&error_code=user_banned',
        },
      ];
      server.failing = 'exchange';
      for (const { label, query } of failures) {
        const popupUser = await openPage(START);
        await startLoginFromHeader(popupUser, headers()[0]);
        await returnFromAuth(query);
        await expectFailureShown(popupUser, `${label}（別ウィンドウ）`);

        vi.stubGlobal('innerWidth', PHONE_WIDTH);
        await startLoginFromHeader(await openPage(START), headers()[0]);
        const { user } = await followRedirect(await returnFromAuth(query));
        await expectFailureShown(user, `${label}（同じタブ）`);
        vi.stubGlobal('innerWidth', PC_WIDTH);
        // 一度知らせたら、次に開いた画面では出さない
        await openPage(START);
        expect(screen.queryByText(LOGIN_FAILURE), label).toBeNull();
        cleanup();
      }
    },
  );

  it(
    'PC では別ウィンドウで認証し、終わると元のウィンドウで操作を続けられる',
    { meta: { criteria: ['auth.layout.desktop-login'] } },
    async () => {
      register();
      const user = await openPage(START);
      await startLoginFromHeader(user, headers()[0]);
      expectAuthStarted('discord');
      expect(signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({ skipBrowserRedirect: true }),
        }),
      );

      const popup = await returnFromAuth();

      expect(popup.close).toHaveBeenCalledOnce();
      expect(popup.location.replace).not.toHaveBeenCalled();
      await user.click(await userMenu());
      expect(
        await screen.findByRole('menuitem', { name: 'プロフィール設定' }),
      ).toBeVisible();
    },
  );

  it(
    'スマホでは同じタブで認証へ移り、終わるとアプリへ戻ってログイン済みになる',
    { meta: { criteria: ['auth.layout.mobile-login'] } },
    async () => {
      register();
      vi.stubGlobal('innerWidth', PHONE_WIDTH);
      const user = await openPage(START);
      await startLoginFromHeader(user, headers()[0]);

      expect(window.open).not.toHaveBeenCalled();
      expect(signInWithOAuth).toHaveBeenCalledWith({
        provider: 'discord',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });

      const tab = await returnFromAuth();
      expect(tab.close).not.toHaveBeenCalled();
      const { url } = await followRedirect(tab);
      expect(url).toBe(START);
      expect(await userMenu()).toBeInTheDocument();
    },
  );
});

describe('利用者を確認できないとき', () => {
  const FAILURE = '利用者を確認できませんでした';
  const expectUnavailableHeaders = async () => {
    // 認証の直後は「Discordでログイン中」が閉じる途中のことがあり、その見出しもヘッダーに数えられる
    const shownHeaders = await waitFor(() => {
      expect(loginProgress()).toBeNull();
      const found = headers();
      expect(found).toHaveLength(2);
      for (const header of found) {
        expect(within(header).getByText(FAILURE)).toBeVisible();
      }
      return found;
    });
    for (const header of shownHeaders) {
      expect(
        within(header).getByRole('button', { name: '再試行' }),
      ).toBeVisible();
      expect(
        within(header).queryByRole('button', { name: 'ログイン' }),
      ).toBeNull();
    }
    expect(screen.queryByRole('dialog')).toBeNull();
  };
  const retry = async (user: ReturnType<typeof userEvent.setup>) => {
    const [button] = screen.getAllByRole('button', { name: '再試行' });
    if (isNil(button)) throw new Error('再試行のボタンがありません');
    await user.click(button);
    expect(reloadPage).toHaveBeenCalledOnce();
    reloadPage.mockClear();
    cleanup();
    await openPage(currentUrl());
  };

  it(
    '認証から戻ったあとに登録済みか調べられなければ、登録も DM の確認も開かず、再試行で続きへ進める',
    { meta: { criteria: ['auth.signup.lookup-failure'] } },
    async () => {
      for (const isRegistered of [true, false]) {
        cleanup();
        server.isSignedIn = false;
        server.row = null;
        if (isRegistered) register(null, null);
        const user = await openPage('/scenarios');
        server.failing = 'users';

        await completeLogin();

        await expectUnavailableHeaders();
        await retry(user);
        await expectUnavailableHeaders();

        server.failing = null;
        await retry(user);
        expect(
          await screen.findByRole('dialog', {
            name: isRegistered ? 'Discordの通知' : 'プロフィール設定',
          }),
        ).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText(FAILURE)).toBeNull());
      }
    },
  );

  it(
    '認証か利用者情報の問い合わせに失敗しても、外枠は未ログインの表示にならず、ログインを案内しない',
    {
      meta: {
        criteria: [
          'auth.error.global-state-unknown',
          'auth.error.no-login-prompt',
        ],
      },
    },
    async () => {
      register();
      signIn();
      for (const failing of ['auth', 'users'] as const) {
        cleanup();
        server.failing = failing;
        const user = await openPage('/scenarios');
        await expectUnavailableHeaders();

        // ログインが要る操作でも、ログインは案内しない
        const [home] = screen.getAllByRole('link', { name: 'ホーム' });
        if (isNil(home)) throw new Error('ホームのリンクがありません');
        await user.click(home);
        expect(
          await screen.findByRole('heading', {
            name: '利用者を確認できませんでした',
          }),
        ).toBeVisible();
        await expectUnavailableHeaders();

        // PC とスマホのクイック操作
        const quickActions = screen.getAllByRole('button', {
          name: 'メニューを開く',
        });
        expect(quickActions).toHaveLength(2);
        for (const quickAction of quickActions) {
          await user.click(quickAction);
          expect(
            await screen.findByRole('button', { name: 'シナリオ検索' }),
          ).toBeInTheDocument();
          expect(screen.queryByRole('button', { name: 'ログイン' })).toBeNull();
          await user.keyboard('{Escape}');
        }

        server.failing = null;
        await retry(user);
        expect(await userMenu()).toBeInTheDocument();
        expect(screen.queryByText(FAILURE)).toBeNull();
      }
    },
  );

  it('画面を開いたあとの取り直しに失敗しても、分かっていた利用者の表示は変えず、分からなければ確認できなかったと出す', async () => {
    const refetch = () =>
      act(async () => {
        for (const listener of authListeners) listener('SIGNED_IN');
      });
    for (const failing of ['auth', 'users'] as const) {
      cleanup();
      server.failing = null;
      server.isSignedIn = false;
      register();
      await openPage('/scenarios');
      signIn();
      server.failing = failing;
      await refetch();
      await expectUnavailableHeaders();

      server.failing = null;
      await refetch();
      expect(await userMenu()).toBeInTheDocument();

      server.failing = failing;
      await refetch();
      expect(await userMenu()).toBeInTheDocument();
      expect(screen.queryByText(FAILURE)).toBeNull();
    }
  });
});

it('確認できなかった画面を取り直して未ログインと分かると、ログインの案内を開く', async () => {
  const renderPage = (isUnavailable: boolean) => (
    <JotaiProvider>
      <SystemMessage />
      <AuthProvider initialIsUnavailable={isUnavailable}>
        <AuthPromptProvider>
          {isUnavailable ? null : (
            <LoginRequired
              title="セッションを作成"
              message="作成するにはログインが必要です"
            />
          )}
        </AuthPromptProvider>
      </AuthProvider>
    </JotaiProvider>
  );
  const { rerender } = render(renderPage(true));

  rerender(renderPage(false));

  expect(
    await screen.findByRole('dialog', { name: 'ログイン / 新規登録' }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/利用者を確認できませんでした/)).toBeNull();
});

describe('Discord のアイコン', () => {
  it(
    'アイコンを持つ人が登録を終えると、プロフィール画像に写したアイコンが出る',
    { meta: { criteria: ['auth.avatar.first-registration'] } },
    async () => {
      server.discordAvatarUrl = discordAvatarUrl(NEW_HASH);
      signIn();
      const user = await openPage('/scenarios');

      await completeSignup(user);

      await waitFor(() => {
        const image = avatarPath(server.row?.user_id ?? '', NEW_HASH);
        expect(headerImages()).toEqual([image, image]);
      });
      expect(bucket.put).toHaveBeenCalledExactlyOnceWith(
        `avatars/${server.row?.user_id}/${NEW_HASH}.png`,
        expect.any(ArrayBuffer),
        { httpMetadata: { contentType: 'image/png' } },
      );
    },
  );

  it(
    'Discord でアイコンを変えてからログインすると、プロフィール画像も新しくなる',
    { meta: { criteria: ['auth.avatar.refresh'] } },
    async () => {
      register(avatarPath(USER_ID, OLD_HASH));
      server.discordAvatarUrl = discordAvatarUrl(NEW_HASH);
      await openPage('/scenarios');

      await completeLogin();

      await userMenu();
      await waitFor(() => expect(loginProgress()).toBeNull());
      const image = avatarPath(USER_ID, NEW_HASH);
      expect(headerImages()).toEqual([image, image]);
      expect(bucket.put).toHaveBeenCalledOnce();
      expect(bucket.delete).toHaveBeenCalledExactlyOnceWith(
        `avatars/${USER_ID}/${OLD_HASH}.png`,
      );
    },
  );

  it(
    'アイコンの取得か差し替えに失敗しても、ログインでき、前の画像のままになる',
    { meta: { criteria: ['auth.avatar.refresh-failure'] } },
    async () => {
      const image = avatarPath(USER_ID, OLD_HASH);
      // 写したあとで使えなかった新しい画像だけは消す
      const failures: [string, () => void, deleted?: string[]][] = [
        [
          'Discord につながらない',
          () => discordCdn.mockRejectedValueOnce(new Error('network')),
        ],
        [
          'Discord がエラーを返す',
          () =>
            discordCdn.mockResolvedValueOnce(
              new Response(null, { status: 500 }),
            ),
        ],
        [
          '保存できない',
          () => bucket.put.mockRejectedValueOnce(new Error('r2')),
        ],
        [
          '利用者の画像を書き換えられない',
          () => {
            server.failing = 'update';
          },
          [`avatars/${USER_ID}/${NEW_HASH}.png`],
        ],
      ];
      server.discordAvatarUrl = discordAvatarUrl(NEW_HASH);

      for (const [name, fail, deleted = []] of failures) {
        register(image);
        server.isSignedIn = false;
        fail();
        await openPage('/scenarios');

        await completeLogin();

        await userMenu();
        await waitFor(() => expect(loginProgress()).toBeNull());
        expect(headerImages(), name).toEqual([image, image]);
        expect(bucket.delete.mock.calls.flat(), name).toEqual(deleted);
        cleanup();
      }
    },
  );
});

describe('ログイン方法の連携', () => {
  // プッシュ通知の欄は、失敗を読み上げられるよう空の知らせを置いている
  const shownAlerts = () =>
    screen
      .queryAllByRole('alert')
      .filter(({ textContent }) => textContent !== '');

  const NAMES = { discord: 'Discord', google: 'Google' } as const;
  const SETTINGS = '/settings';
  /** 「連携」を押せる場所。Discord はアカウントの欄と「Discord連携」の節の2か所にある */
  const ENTRIES = [
    { provider: 'discord', region: 'アカウント', section: 'account' },
    { provider: 'discord', region: 'Discord連携', section: 'discord' },
    { provider: 'google', region: 'アカウント', section: 'account' },
  ] as const;
  type Entry = (typeof ENTRIES)[number];

  const region = (name: string) =>
    within(screen.getByRole('region', { name, hidden: true }));
  const methodRow = (provider: LoginProvider) => {
    const row = region('アカウント')
      .getAllByRole('listitem', { hidden: true })
      .find((item) => item.textContent?.startsWith(NAMES[provider]));
    if (isNil(row)) throw new Error('ログイン方法の行がありません');
    return row;
  };
  const linkButton = ({ provider, region: name }: Entry) =>
    region(name).queryByRole('button', {
      name: `${NAMES[provider]}を連携`,
      hidden: true,
    });
  const linkProgress = () =>
    screen.queryByRole('dialog', { name: /を連携中$/ });

  /** その方法だけを連携していない、登録済みの人 */
  const openSettingsWithout = async (
    provider: LoginProvider,
    answeredAt: string | null = ANSWERED_AT,
  ) => {
    register(null, answeredAt);
    if (provider === 'discord' && !isNil(server.row))
      server.row = { ...server.row, discord_account_id: null };
    server.providers = [provider === 'discord' ? 'google' : 'discord'];
    signIn();
    return openPage(SETTINGS);
  };
  const startLink = async (
    user: ReturnType<typeof userEvent.setup>,
    entry: Entry,
  ) => {
    linkIdentity.mockClear();
    const button = linkButton(entry);
    if (isNil(button)) throw new Error('「連携」がありません');
    await user.click(button);
    await waitFor(() => expect(linkIdentity).toHaveBeenCalledOnce());
  };
  /** 認証先で承認し、認証サーバーが利用者につなげる */
  const approve = (provider: LoginProvider) => {
    server.providers = [...server.providers, provider];
    return returnFromAuth();
  };
  /** 同じタブで認証から戻り、コールバックが移した画面を開く */
  const reopen = async (tab: Awaited<ReturnType<typeof returnFromAuth>>) => {
    expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith(SETTINGS);
    cleanup();
    return openPage(SETTINGS);
  };

  it(
    'アカウントの欄の「連携」を押すと、そのログイン方法の認証が始まる',
    { meta: { criteria: ['auth.providers.link-start'] } },
    async () => {
      for (const entry of ENTRIES.filter(
        ({ section }) => section === 'account',
      )) {
        const user = await openSettingsWithout(entry.provider);
        vi.mocked(window.open).mockClear();

        await startLink(user, entry);

        expect(linkIdentity).toHaveBeenCalledWith(
          expect.objectContaining({
            provider: entry.provider,
            options: expect.objectContaining({
              redirectTo: `${window.location.origin}/auth/callback`,
            }),
          }),
        );
        await waitFor(() =>
          expect(window.open).toHaveBeenLastCalledWith(
            AUTHORIZE_URL,
            expect.any(String),
            expect.any(String),
          ),
        );
        expect(signInWithOAuth).not.toHaveBeenCalled();
        expect(
          await screen.findByRole('dialog', {
            name: `${NAMES[entry.provider]}を連携中`,
          }),
        ).toBeVisible();
        cleanup();
      }
    },
  );

  it(
    '「Discord連携」の節の「連携」を押すと、Discord の認証が始まる',
    { meta: { criteria: ['auth.providers.group-link-start'] } },
    async () => {
      const user = await openSettingsWithout('discord');

      await startLink(user, ENTRIES[1]);

      expect(linkIdentity).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'discord' }),
      );
      await waitFor(() =>
        expect(window.open).toHaveBeenLastCalledWith(
          AUTHORIZE_URL,
          expect.any(String),
          expect.any(String),
        ),
      );
    },
  );

  it(
    '別ウィンドウで連携している間は、どの方法かを示し、取りやめるまでアプリ設定を操作できない',
    { meta: { criteria: ['auth.providers.link-progress'] } },
    async () => {
      for (const entry of ENTRIES) {
        const user = await openSettingsWithout(entry.provider);
        await startLink(user, entry);
        const progress = await screen.findByRole('dialog', {
          name: `${NAMES[entry.provider]}を連携中`,
        });
        const name = `${NAMES[entry.provider]}を連携`;
        await waitFor(() =>
          expect(screen.queryByRole('button', { name })).toBeNull(),
        );

        await user.click(
          within(progress).getByRole('button', { name: 'キャンセル' }),
        );

        await waitFor(() => expect(linkProgress()).toBeNull());
        expect(loginPopup.close).toHaveBeenCalled();
        await waitFor(() => expect(linkButton(entry)).toHaveFocus());
        cleanup();
      }
    },
  );

  /** 認証の画面の行き先が、まだ届いていない状態で始める */
  const startWithoutUrl = async () => {
    const user = await openSettingsWithout('discord');
    const { promise, resolve } =
      Promise.withResolvers<Awaited<ReturnType<typeof linkIdentity>>>();
    linkIdentity.mockReturnValueOnce(promise);
    vi.mocked(window.open).mockClear();
    await startLink(user, ENTRIES[1]);
    return {
      user,
      answer: () => resolve({ data: { url: AUTHORIZE_URL }, error: null }),
    };
  };

  it('スマホで行き先を待つ間は、押した「連携」が処理中になり、もう一度押しても認証は増えない', async () => {
    vi.stubGlobal('innerWidth', PHONE_WIDTH);
    const { user, answer } = await startWithoutUrl();

    expect(linkButton(ENTRIES[1])).toHaveAttribute('aria-disabled', 'true');
    expect(linkButton(ENTRIES[0])).not.toHaveAttribute('aria-disabled');
    for (const entry of ENTRIES.slice(0, 2))
      await user.click(linkButton(entry) as HTMLElement);
    expect(linkIdentity).toHaveBeenCalledOnce();

    answer();
    await waitFor(() =>
      expect(linkButton(ENTRIES[1])).not.toHaveAttribute('aria-disabled'),
    );
    expect(window.open).not.toHaveBeenCalled();
  });

  it('PC では行き先を待つ前に別ウィンドウを開き、待つ間に閉じると連携をやめる', async () => {
    const { answer } = await startWithoutUrl();
    // 待ったあとに開くと、ブラウザーに止められる
    expect(window.open).toHaveBeenCalledExactlyOnceWith(
      '',
      expect.any(String),
      expect.any(String),
    );
    expect(linkProgress()).toBeVisible();

    loginPopup.closed = true;
    answer();

    await waitFor(() => expect(linkProgress()).toBeNull(), { timeout: 3000 });
    expect(window.open).toHaveBeenCalledOnce();
    expect(shownAlerts()).toEqual([]);
  });

  it(
    '連携に成功すると、アプリ設定のまま「連携」がアカウント名に替わる',
    { meta: { criteria: ['auth.providers.link-done'] } },
    async () => {
      for (const width of [PC_WIDTH, PHONE_WIDTH])
        for (const entry of ENTRIES) {
          vi.stubGlobal('innerWidth', width);
          const user = await openSettingsWithout(entry.provider);
          await startLink(user, entry);

          const returned = await approve(entry.provider);
          if (width === PHONE_WIDTH) await reopen(returned);

          const accountName =
            entry.provider === 'discord' ? 'はるか' : GOOGLE_EMAIL;
          await waitFor(() =>
            expect(methodRow(entry.provider)).toHaveTextContent(
              `${NAMES[entry.provider]}${accountName}`,
            ),
          );
          await waitFor(() => expect(linkProgress()).toBeNull());
          expect(linkButton(entry)).toBeNull();
          expect(currentUrl()).toBe(SETTINGS);
          expect(screen.queryByText(/おかえりなさい/)).toBeNull();
          expect(shownAlerts()).toEqual([]);
          cleanup();
        }
    },
  );

  it(
    '連携に成功すると、Discord なら DM 通知のスイッチへ、Google ならログイン方法の行へフォーカスが移る',
    { meta: { criteria: ['auth.providers.link-focus'] } },
    async () => {
      for (const width of [PC_WIDTH, PHONE_WIDTH])
        for (const entry of ENTRIES) {
          vi.stubGlobal('innerWidth', width);
          const user = await openSettingsWithout(entry.provider);
          await startLink(user, entry);
          const returned = await approve(entry.provider);
          if (width === PHONE_WIDTH) await reopen(returned);

          await waitFor(() => expect(linkProgress()).toBeNull());
          // 閉じたダイアログが、遅れてフォーカスを戻すことがある
          await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
          expect(document.activeElement).toBe(
            entry.provider === 'discord'
              ? screen.getByRole('switch', { name: 'DM通知' })
              : methodRow('google'),
          );
          cleanup();
        }
    },
  );

  it(
    'DM 通知に未回答の人が Discord を連携すると、DM 通知の確認が開き、フォーカスも移る',
    { meta: { criteria: ['auth.providers.dm-after-link'] } },
    async () => {
      for (const width of [PC_WIDTH, PHONE_WIDTH]) {
        vi.stubGlobal('innerWidth', width);
        cookieJar.clear();
        const user = await openSettingsWithout('discord', null);
        expect(screen.queryByRole('dialog')).toBeNull();
        await startLink(user, ENTRIES[1]);

        const returned = await approve('discord');
        if (width === PHONE_WIDTH) await reopen(returned);

        const prompt = await screen.findByRole('dialog', {
          name: 'Discordの通知',
        });
        await waitFor(() =>
          expect(prompt).toContainElement(
            document.activeElement as HTMLElement,
          ),
        );

        await user.click(
          within(prompt).getByRole('button', { name: '受け取らない' }),
        );
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() =>
          expect(screen.getByRole('switch', { name: 'DM通知' })).toHaveFocus(),
        );
        cleanup();
      }
    },
  );

  it(
    'Discord のアイコンを持つ人が連携すると、プロフィール画像がそのアイコンに変わる',
    { meta: { criteria: ['auth.providers.avatar-after-link'] } },
    async () => {
      server.discordAvatarUrl = discordAvatarUrl(NEW_HASH);
      const user = await openSettingsWithout('discord');
      expect(headerImages()).toEqual([null, null]);
      await startLink(user, ENTRIES[1]);

      await approve('discord');

      const image = avatarPath(USER_ID, NEW_HASH);
      await waitFor(() => expect(headerImages()).toEqual([image, image]));
    },
  );

  it(
    '取り消すか別ウィンドウを閉じると、エラーを出さずに、元の画面でもう一度連携を始められる',
    { meta: { criteria: ['auth.providers.link-cancel'] } },
    async () => {
      for (const entry of ENTRIES)
        for (const way of ['取り消し', '閉じる', 'スマホで取り消し']) {
          vi.stubGlobal(
            'innerWidth',
            way === 'スマホで取り消し' ? PHONE_WIDTH : PC_WIDTH,
          );
          let user = await openSettingsWithout(entry.provider);
          await startLink(user, entry);

          if (way === '閉じる') loginPopup.closed = true;
          else {
            const tab = await returnFromAuth('error=access_denied');
            if (way === 'スマホで取り消し') user = await reopen(tab);
          }
          await waitFor(() => expect(linkProgress(), way).toBeNull(), {
            timeout: 3000,
          });

          expect(shownAlerts(), way).toEqual([]);
          expect(screen.queryByText(/できませんでした/), way).toBeNull();
          await startLink(user, entry);
          cleanup();
        }
    },
  );

  /** 失敗して戻ったとき、押した節だけに文を出し、知らせて、「連携」を押し直せることを確かめる */
  const expectLinkFailure = async (
    query: string,
    message: (name: string) => string,
  ) => {
    for (const width of [PC_WIDTH, PHONE_WIDTH])
      for (const entry of ENTRIES) {
        vi.stubGlobal('innerWidth', width);
        const user = await openSettingsWithout(entry.provider);
        await startLink(user, entry);

        const returned = await returnFromAuth(query);
        if (width === PHONE_WIDTH) await reopen(returned);
        const alert = await region(entry.region).findByRole(
          'alert',
          { hidden: true },
          { timeout: 3000 },
        );
        // 読み上げの対象から外れている間に出すと、知らせが届かない
        expect(alert.closest('[aria-hidden="true"]')).toBeNull();
        await waitFor(() => expect(linkProgress()).toBeNull());
        expect(alert.textContent).toBe(message(NAMES[entry.provider]));
        expect(shownAlerts()).toHaveLength(1);
        await waitFor(() => expect(linkButton(entry)).toHaveFocus());
        expect(server.row?.discord_account_id).toBe(
          entry.provider === 'discord' ? null : '100',
        );
        cleanup();
      }
  };

  it(
    '別の利用者につながっているアカウントなら、押した節にその理由を表示する',
    {
      meta: {
        criteria: [
          'auth.providers.link-conflict',
          'auth.providers.link-error-announced',
        ],
      },
    },
    () =>
      expectLinkFailure(
        'error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user',
        (name) =>
          `${name}を連携できませんでした。この${name}アカウントは、別の登録で使われています。`,
      ),
  );

  it(
    'ほかの理由で失敗すると、押した節に連携できなかったことを表示する',
    { meta: { criteria: ['auth.providers.link-failed'] } },
    async () => {
      await expectLinkFailure(
        'error=server_error&error_code=unexpected_failure',
        (name) => `${name}を連携できませんでした。`,
      );
    },
  );

  it('認証を始められないときも、押した節に表示し、押し直すと消える', async () => {
    for (const fail of [
      () =>
        linkIdentity.mockResolvedValueOnce({
          data: { url: null },
          error: new Error('manual linking is disabled'),
        }),
      () => linkIdentity.mockRejectedValueOnce(new Error('Failed to fetch')),
      () => vi.mocked(window.open).mockReturnValueOnce(null),
    ]) {
      const user = await openSettingsWithout('discord');
      fail();
      await user.click(linkButton(ENTRIES[1]) as HTMLElement);

      expect(await region('Discord連携').findByRole('alert')).toHaveTextContent(
        'Discordを連携できませんでした。',
      );
      await startLink(user, ENTRIES[1]);
      await waitFor(() => expect(shownAlerts()).toEqual([]));
      cleanup();
    }
  });

  it('別のタブで先に連携を終えていれば、失敗ではなく連携済みとして扱う', async () => {
    const user = await openSettingsWithout('google');
    await startLink(user, ENTRIES[2]);
    server.providers = ['discord', 'google'];

    await returnFromAuth('error=x&error_code=identity_already_exists');

    await waitFor(() =>
      expect(methodRow('google')).toHaveTextContent(GOOGLE_EMAIL),
    );
    expect(shownAlerts()).toEqual([]);
  });

  it('先に連携を終えていたのが Discord なら、番号も写す', async () => {
    const user = await openSettingsWithout('discord');
    await startLink(user, ENTRIES[1]);
    server.providers = ['google', 'discord'];

    await returnFromAuth('error=x&error_code=identity_already_exists');

    await waitFor(() => expect(server.row?.discord_account_id).toBe('100'));
  });
});
