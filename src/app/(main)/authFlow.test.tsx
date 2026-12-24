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
import UserProfilePage from './users/[id]/page';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { GET as authCallback } from '@/app/(auth)/auth/callback/route';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';
import { ok } from '@/types/result';

import type { ReactElement } from 'react';
import type { Database } from '@/db/types';

/**
 * ログインの入口から、認証のコールバック・戻り先・初回の登録までを、画面の外枠ごとつなげて確かめる。
 * 差し替えるのは Supabase・Discord・R2 と、Next.js の画面の移動だけ。
 */

type UserRow = Pick<
  Database['public']['Tables']['users']['Row'],
  | 'user_id'
  | 'discord_account_id'
  | 'nickname'
  | 'image'
  | 'role'
  | 'discord_dm_answered_at'
>;

type RegisterParams = Pick<
  Database['public']['Functions']['register_current_user']['Args'],
  'p_user_id' | 'p_nickname' | 'p_image'
>;

const USER_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const OLD_HASH = '0'.repeat(32);
const NEW_HASH = 'a'.repeat(32);
const discordAvatarUrl = (hash: string) =>
  `https://cdn.discordapp.com/avatars/100/${hash}.png`;
const avatarPath = (userId: string, hash: string) =>
  `/api/avatars/${userId}/${hash}.png`;
const ANSWERED_AT = '2026-12-24T00:00:00Z';
const AUTHORIZE_URL = 'https://auth.example/authorize';

const { bucket, cookieJar, router, server, signInWithOAuth } = vi.hoisted(
  () => ({
    /** ブラウザーが持つ Cookie。コールバックが残し、共通の外枠が読む */
    cookieJar: new Map<string, string>(),
    bucket: { put: vi.fn(), delete: vi.fn() },
    router: { push: vi.fn(), refresh: vi.fn() },
    signInWithOAuth: vi.fn(),
    /** 認証サーバーと users テーブルの代わり */
    server: {
      isSignedIn: false,
      discordAvatarUrl: null as string | null,
      row: null as UserRow | null,
    },
  }),
);

const buildClient = () => ({
  auth: {
    signInWithOAuth,
    exchangeCodeForSession: async () => {
      server.isSignedIn = true;
      return { error: null };
    },
    getUser: async () => ({
      data: {
        user: server.isSignedIn
          ? {
              id: 'auth-1',
              identities: [],
              user_metadata: {
                avatar_url: server.discordAvatarUrl,
                full_name: 'haruka',
                custom_claims: { global_name: 'はるか' },
              },
            }
          : null,
      },
      error: null,
    }),
    onAuthStateChange: () => ({
      data: { subscription: { unsubscribe: () => {} } },
    }),
  },
  rpc: (name: string, params?: RegisterParams) => {
    if (name === 'register_current_user') {
      server.row = {
        user_id: params?.p_user_id ?? '',
        discord_account_id: '100',
        nickname: params?.p_nickname ?? '',
        image: params?.p_image ?? null,
        role: 'MEMBER',
        discord_dm_answered_at: ANSWERED_AT,
      };
      return Promise.resolve({ error: null });
    }
    if (name === 'record_current_user_login')
      return Promise.resolve({ error: null });
    return {
      select: () => ({
        maybeSingle: async () => ({
          data: server.isSignedIn ? server.row : null,
          error: null,
        }),
      }),
    };
  },
  from: () => ({
    update: (values: Partial<UserRow>) => ({
      eq: async () => {
        if (!isNil(server.row)) server.row = { ...server.row, ...values };
        return { error: null };
      },
    }),
  }),
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: () => buildClient(),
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
  getUserById: async (id: string) => {
    const row = server.row;
    return ok(
      isNil(row) || row.user_id !== id
        ? null
        : {
            userId: row.user_id,
            userName: 'haruka',
            nickname: row.nickname,
            bio: null,
            image: row.image,
            createdAt: '2026-10-31T15:00:00',
            lastloginAt: null,
          },
    );
  },
  getHostedRecruitments: async () => ok([]),
  getUserPlayRecords: async () => ok({ records: [], isLimited: false }),
  getCompletedPlays: async () => ok([]),
  getUserReviews: async () => ok([]),
}));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return isNil(value) ? undefined : { name, value };
    },
    set: ({ name, value }: { name: string; value: string }) =>
      cookieJar.set(name, value),
  }),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => router,
}));

const discordCdn = vi.fn<() => Promise<Response>>();

/** サーバーで描く画面の中身の代わり。登録済みかどうかで内容が変わる */
const readPage = () => (
  <p>{isNil(server.row) ? '登録前の内容' : `${server.row.nickname}の内容`}</p>
);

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
        await MainLayout({ children: readPage() })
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

/** 認証を終えた Discord から、アプリのコールバックに戻ってきたところの HTML を動かす。 */
const returnFromDiscord = async (windowName: 'discord-auth' | '') => {
  const response = await authCallback(
    new Request('http://localhost:3000/auth/callback?code=code'),
  );
  const script = /<script>([\s\S]*?)<\/script>/.exec(
    await response.text(),
  )?.[1];
  if (isNil(script)) throw new Error('コールバックのスクリプトがありません');
  const callbackWindow = {
    name: windowName,
    close: vi.fn(),
    location: { replace: vi.fn<(url: string) => void>() },
    sessionStorage: window.sessionStorage,
  };
  await act(async () => {
    new Function('window', script)(callbackWindow);
  });
  return callbackWindow;
};

const register = (
  image: string | null = null,
  answeredAt: string | null = ANSWERED_AT,
) => {
  server.row = {
    user_id: USER_ID,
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
/** PC とスマホのヘッダー（出し分けは CSS なので、jsdom には両方ある） */
const headers = () => screen.getAllByRole('banner');
const userMenu = () =>
  screen.findByRole('button', { name: 'ユーザーメニュー: はるか' });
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
    discordAvatarUrl: null,
    row: null,
  });
  cookieJar.clear();
  window.sessionStorage.clear();
  signInWithOAuth.mockResolvedValue({
    data: { url: AUTHORIZE_URL },
    error: null,
  });
  vi.spyOn(window, 'open').mockReturnValue(null);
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

const expectDiscordAuthStarted = () => {
  expect(signInWithOAuth).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      provider: 'discord',
      options: expect.objectContaining({
        redirectTo: `${window.location.origin}/auth/callback`,
      }),
    }),
  );
  expect(window.open).toHaveBeenCalledExactlyOnceWith(
    AUTHORIZE_URL,
    'discord-auth',
    expect.any(String),
  );
};

describe('ログインの入口', () => {
  it(
    '未ログインの人がヘッダーの「ログイン」を押すと、Discord の認証が始まる',
    { meta: { criteria: ['auth.login.header'] } },
    async () => {
      const user = await openPage('/scenarios');
      expect(headers()).toHaveLength(2);

      for (const header of headers()) {
        signInWithOAuth.mockClear();
        vi.mocked(window.open).mockClear();
        await user.click(
          within(header).getByRole('button', { name: 'ログイン' }),
        );

        await waitFor(expectDiscordAuthStarted);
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
          within(prompt).getByRole('button', { name: 'あとで' }),
        );
        await waitFor(() => expect(authPrompt()).toBeNull());
      }
    },
  );

  const openAuthPrompt = async () => {
    const user = await openPage('/scenarios');
    const [entry] = screen.getAllByRole('link', { name: 'ホーム' });
    if (isNil(entry)) throw new Error('ホームのリンクがありません');
    await user.click(entry);
    await screen.findByRole('dialog', { name: 'ログイン / 新規登録' });
    return user;
  };

  it(
    'ログインの案内の「Discordで続ける」で、Discord の認証が始まる',
    { meta: { criteria: ['auth.login.prompt-continue'] } },
    async () => {
      const user = await openAuthPrompt();
      expect(signInWithOAuth).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Discordで続ける' }));

      await waitFor(expectDiscordAuthStarted);
    },
  );

  it(
    'ログインの案内の「あとで」で閉じ、認証を始めずに元の画面を使える',
    { meta: { criteria: ['auth.login.prompt-dismiss'] } },
    async () => {
      const user = await openAuthPrompt();

      await user.click(screen.getByRole('button', { name: 'あとで' }));

      await waitFor(() => expect(authPrompt()).toBeNull());
      expect(signInWithOAuth).not.toHaveBeenCalled();
      expect(currentUrl()).toBe('/scenarios');
      // 案内を閉じたあとは、画面の操作を受け付ける
      const [tone] = screen.getAllByRole('combobox', { name: '配色' });
      if (isNil(tone)) throw new Error('配色の選択がありません');
      await user.click(tone);
      await waitFor(() =>
        expect(tone).toHaveAttribute('aria-expanded', 'true'),
      );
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
      const user = await openPage('/');
      const [login] = screen.getAllByRole('button', {
        name: 'Discordでログイン',
      });
      if (isNil(login)) throw new Error('ログインのボタンがありません');
      await user.click(login);

      // PC は別ウィンドウで認証し、元のウィンドウが移る
      const popup = await returnFromDiscord('discord-auth');
      expect(popup.close).toHaveBeenCalledOnce();
      await waitFor(() => expect(currentUrl()).toBe('/home'));
      expect(await userMenu()).toBeInTheDocument();

      // スマホは同じタブで認証し、そのタブが移る
      const tab = await returnFromDiscord('');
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
        await returnFromDiscord('discord-auth');
        await waitFor(() => expect(currentUrl(), returnTo).toBe('/home'));

        window.sessionStorage.setItem(AUTH_RETURN_TO_KEY, returnTo);
        const tab = await returnFromDiscord('');
        expect(tab.location.replace, returnTo).toHaveBeenCalledExactlyOnceWith(
          '/home',
        );
      }
    },
  );

  it(
    '登録済みの人が認証から戻ると、プロフィール登録を出さずにログイン済みの画面になる',
    { meta: { criteria: ['auth.return.registered'] } },
    async () => {
      register();
      await openPage('/scenarios');

      await returnFromDiscord('discord-auth');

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

    await returnFromDiscord('discord-auth');

    expect(
      await screen.findByRole('dialog', { name: 'Discordの通知' }),
    ).toBeInTheDocument();
  });

  it(
    'まだ登録していない人が認証から戻ると、プロフィール登録が自動で開く',
    { meta: { criteria: ['auth.signup.open'] } },
    async () => {
      await openPage('/scenarios');
      expect(signupDialog()).toBeNull();

      await returnFromDiscord('discord-auth');

      expect(
        await screen.findByRole('dialog', { name: 'プロフィール設定' }),
      ).toBeVisible();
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
          /^\/users\/([^/]+)$/.exec(link.getAttribute('href') ?? '') ?? [];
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

      await returnFromDiscord('discord-auth');

      await userMenu();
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
      const failures: [string, () => void][] = [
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
      ];
      server.discordAvatarUrl = discordAvatarUrl(NEW_HASH);

      for (const [name, fail] of failures) {
        register(image);
        server.isSignedIn = false;
        fail();
        await openPage('/scenarios');

        await returnFromDiscord('discord-auth');

        await userMenu();
        expect(headerImages(), name).toEqual([image, image]);
        expect(bucket.delete, name).not.toHaveBeenCalled();
        cleanup();
      }
    },
  );
});
