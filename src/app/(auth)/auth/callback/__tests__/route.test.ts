import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { Script } from 'node:vm';

const {
  createClientMock,
  syncDiscordAvatar,
  deleteAvatar,
  logError,
  setCookie,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  logError: vi.fn(),
  syncDiscordAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
  setCookie: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ set: setCookie }),
}));

vi.mock('@/lib/storage/discordAvatar', () => ({
  syncDiscordAvatar,
  deleteAvatar,
}));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: createClientMock,
}));

/** 最終ログインの記録は成功させ、利用者の取得には渡した結果を返す。 */
const mockRpc = (
  currentUser: object,
  recordLogin: () => Promise<{ error: Error | null }> = async () => ({
    error: null,
  }),
) =>
  vi.fn((name: string) =>
    name === 'record_current_user_login' ? recordLogin() : currentUser,
  );

const getCallbackScript = async (code?: string) => {
  const url = new URL('http://localhost:3000/auth/callback');
  if (code) url.searchParams.set('code', code);
  const response = await GET(new Request(url));
  const html = await response.text();
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!script) throw new Error('認証コールバックのスクリプトがありません');
  return new Script(script);
};

const createBrowserContext = (
  name: string,
  savedReturnTo: string | null,
  draftReturnTo: string | null = null,
) => {
  const postMessage = vi.fn();
  const closeChannel = vi.fn();
  const channelNames: string[] = [];
  class TestBroadcastChannel {
    postMessage = postMessage;
    close = closeChannel;

    constructor(channelName: string) {
      channelNames.push(channelName);
    }
  }
  const browserWindow = {
    name,
    close: vi.fn(),
    location: { replace: vi.fn() },
    sessionStorage: {
      getItem: vi.fn().mockReturnValue(savedReturnTo),
      removeItem: vi.fn(),
      setItem: vi.fn(),
    },
    localStorage: { getItem: vi.fn().mockReturnValue(draftReturnTo) },
  };
  return {
    context: { window: browserWindow, BroadcastChannel: TestBroadcastChannel },
    browserWindow,
    postMessage,
    closeChannel,
    channelNames,
  };
};

describe('認証コールバックHTML', () => {
  beforeEach(() => {
    createClientMock.mockReset();
    syncDiscordAvatar.mockReset();
    // アイコンは変わっていない扱いにする（HTML の確かめに関係しないため）
    syncDiscordAvatar.mockImplementation(
      async ({ currentImage }: { currentImage: string | null }) => ({
        success: true,
        data: currentImage,
      }),
    );
    createClientMock.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'auth-user', user_metadata: {} } },
        }),
      },
      rpc: mockRpc({
        select: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { nickname: 'テスト"</script>\\ユーザー' },
          }),
        }),
      }),
    });
  });

  it('生成したJavaScript全体を構文エラーなく読み込める', async () => {
    await expect(getCallbackScript()).resolves.toBeInstanceOf(Script);
  });

  it('ポップアップは認証成功を親画面へ通知して閉じる', async () => {
    const browser = createBrowserContext('discord-auth', null);
    const script = await getCallbackScript('test-code');

    script.runInNewContext(browser.context);

    expect(browser.channelNames).toEqual(['auth']);
    expect(browser.postMessage).toHaveBeenCalledWith({
      type: 'success',
      redirectTo: '/home',
      isNewUser: false,
      nickname: 'テスト"</script>\\ユーザー',
    });
    expect(browser.closeChannel).toHaveBeenCalledOnce();
    expect(browser.browserWindow.close).toHaveBeenCalledOnce();
    expect(browser.browserWindow.location.replace).not.toHaveBeenCalled();
  });

  it('通常ウィンドウは保存されたアプリ内URLへ戻る', async () => {
    const returnTo = '/recruitments?systems=coc';
    const browser = createBrowserContext('', returnTo);
    const script = await getCallbackScript('test-code');

    script.runInNewContext(browser.context);

    expect(browser.browserWindow.location.replace).toHaveBeenCalledWith(
      returnTo,
    );
    expect(
      browser.browserWindow.sessionStorage.removeItem,
    ).toHaveBeenCalledWith('scenario-manager:auth-return-to');
    expect(browser.browserWindow.close).not.toHaveBeenCalled();
  });

  it(
    '別のタブで戻って戻り先が無いときは、書きかけの入力がある画面へ戻る',
    { meta: { criteria: ['common.login-expired.return-to-form'] } },
    async () => {
      const browser = createBrowserContext('', null, '/sessions/new');
      const script = await getCallbackScript('test-code');
      script.runInNewContext(browser.context);
      expect(browser.browserWindow.localStorage.getItem).toHaveBeenCalledWith(
        'scenario-manager:form-draft-return-to',
      );
      expect(browser.browserWindow.location.replace).toHaveBeenCalledWith(
        '/sessions/new',
      );
    },
  );

  it.each([
    '//outside.example',
    '/\\outside.example',
    '/auth/callback',
    'https://outside.example',
  ])('不正な戻り先 %s は使用しない', async (returnTo) => {
    const browser = createBrowserContext('', returnTo);
    const script = await getCallbackScript();

    script.runInNewContext(browser.context);

    expect(browser.browserWindow.location.replace).toHaveBeenCalledWith(
      '/home',
    );
  });
});

describe('ログインのたびのアイコンの写し直し', () => {
  const USER_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
  const DISCORD_AVATAR_URL =
    'https://cdn.discordapp.com/avatars/1/8c85bf4ea0a17e2ece14a747121ea01d.png';
  const OLD_IMAGE = `/api/avatars/${USER_ID}/old.png`;
  const NEW_IMAGE = `/api/avatars/${USER_ID}/new.png`;
  const updateEq = vi.fn();
  const update = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    update.mockReturnValue({ eq: updateEq });
    updateEq.mockResolvedValue({ error: null });
    deleteAvatar.mockResolvedValue({ success: true, data: undefined });
    createClientMock.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: 'auth-user',
              user_metadata: { avatar_url: DISCORD_AVATAR_URL },
            },
          },
        }),
      },
      rpc: mockRpc({
        select: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { user_id: USER_ID, nickname: 'テスト', image: OLD_IMAGE },
          }),
        }),
      }),
      from: vi.fn().mockReturnValue({ update }),
    });
  });

  const login = () =>
    GET(new Request('http://localhost:3000/auth/callback?code=test-code'));

  it('アイコンが変わっていれば users.image を差し替え、前の画像を消す', async () => {
    syncDiscordAvatar.mockResolvedValue({ success: true, data: NEW_IMAGE });

    await login();

    expect(syncDiscordAvatar).toHaveBeenCalledWith({
      userId: USER_ID,
      discordAvatarUrl: DISCORD_AVATAR_URL,
      currentImage: OLD_IMAGE,
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ image: NEW_IMAGE }),
    );
    expect(updateEq).toHaveBeenCalledWith('user_id', USER_ID);
    expect(deleteAvatar).toHaveBeenCalledExactlyOnceWith(OLD_IMAGE, USER_ID);
  });

  it('Discord のアイコンが無くなっていれば画像なしにし、前の画像を消す', async () => {
    syncDiscordAvatar.mockResolvedValue({ success: true, data: null });

    await login();

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ image: null }),
    );
    expect(deleteAvatar).toHaveBeenCalledExactlyOnceWith(OLD_IMAGE, USER_ID);
  });

  it('アイコンが同じなら何も書き換えない', async () => {
    syncDiscordAvatar.mockResolvedValue({ success: true, data: OLD_IMAGE });

    await login();

    expect(update).not.toHaveBeenCalled();
    expect(deleteAvatar).not.toHaveBeenCalled();
  });

  it('写せなくてもログインは成功させ、users.image を変えない', async () => {
    syncDiscordAvatar.mockResolvedValue({
      success: false,
      error: new Error('fetch failed'),
    });

    const response = await login();

    expect(await response.text()).toContain('"type":"success"');
    expect(update).not.toHaveBeenCalled();
  });

  it('users.image を書き換えられなければ、新しく写した画像を消して前の画像を残す', async () => {
    syncDiscordAvatar.mockResolvedValue({ success: true, data: NEW_IMAGE });
    updateEq.mockResolvedValue({ error: { message: 'denied' } });

    await login();

    expect(deleteAvatar).toHaveBeenCalledExactlyOnceWith(NEW_IMAGE, USER_ID);
  });
});

describe('Discord でログインした目印', () => {
  const exchangeCodeForSession = vi.fn();
  const getUser = vi.fn();
  const maybeSingle = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    exchangeCodeForSession.mockResolvedValue({ error: null });
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-user', user_metadata: {} } },
    });
    maybeSingle.mockResolvedValue({
      data: { user_id: 'user', nickname: 'テスト', image: null },
    });
    syncDiscordAvatar.mockResolvedValue({ success: true, data: null });
    createClientMock.mockResolvedValue({
      auth: { exchangeCodeForSession, getUser },
      rpc: () => ({ select: () => ({ maybeSingle }) }),
    });
  });

  const callback = (url = 'https://example.test/auth/callback?code=ok') =>
    GET(new Request(url));

  it('本人の Auth ID を、画面のスクリプトから読めない Cookie に認証と同じ期限で残す', async () => {
    await callback();

    expect(setCookie).toHaveBeenCalledExactlyOnceWith({
      name: 'discord-login',
      value: 'auth-user',
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 400 * 24 * 60 * 60,
    });
  });

  it('http の開発環境でも残せるよう、Secure を付けない', async () => {
    await callback('http://localhost:3000/auth/callback?code=ok');

    expect(setCookie).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: 'auth-user', secure: false }),
    );
  });

  it('まだ登録していない人にも残す', async () => {
    maybeSingle.mockResolvedValue({ data: null });

    await callback();

    expect(setCookie).toHaveBeenCalledOnce();
  });

  it('アイコンの写し直しで例外が出ても、先に残してある', async () => {
    syncDiscordAvatar.mockRejectedValue(new Error('R2'));

    await callback().catch(() => undefined);

    expect(setCookie).toHaveBeenCalledOnce();
  });

  it('ログインを取りやめたとき・失敗したとき・本人を確かめられないときは残さない', async () => {
    await callback('https://example.test/auth/callback?error=access_denied');

    exchangeCodeForSession.mockResolvedValueOnce({ error: { message: 'x' } });
    await callback();

    getUser.mockResolvedValueOnce({ data: { user: null } });
    await callback();

    expect(setCookie).not.toHaveBeenCalled();
  });
});

describe('ログインのたびの最終ログインの記録', () => {
  const recordLogin = vi.fn();

  const login = (currentUser: { nickname: string } | null) => {
    createClientMock.mockResolvedValue({
      auth: {
        exchangeCodeForSession: async () => ({ error: null }),
        getUser: async () => ({
          data: { user: { id: 'auth-user', user_metadata: {} } },
        }),
      },
      rpc: mockRpc(
        {
          select: () => ({ maybeSingle: async () => ({ data: currentUser }) }),
        },
        recordLogin,
      ),
    });
    return GET(new Request('http://localhost:3000/auth/callback?code=code'));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    recordLogin.mockResolvedValue({ error: null });
    syncDiscordAvatar.mockResolvedValue({ success: true, data: undefined });
  });

  it(
    '記録に失敗してもログインは成功させ、失敗した操作と理由はログだけに残す',
    { meta: { commonEvidence: ['auth-callback-login-record-failure'] } },
    async () => {
      const error = new Error('internal database error');
      recordLogin.mockResolvedValue({ error });

      const response = await login({ nickname: 'テスト' });

      const html = await response.text();
      expect(html).toContain('"type":"success"');
      expect(html).not.toContain('internal database error');
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.arrayContaining([
          expect.stringContaining('最終ログインを記録できませんでした'),
        ]),
        error,
      );
    },
  );

  it('初回の登録がまだの人には記録を頼まない', async () => {
    const response = await login(null);

    expect(await response.text()).toContain('"isNewUser":true');
    expect(recordLogin).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });
});
