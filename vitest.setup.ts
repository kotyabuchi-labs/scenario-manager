import { vi } from 'vitest';

// 純粋テストが意図せず実DBへ接続する場合は、その場で失敗させる。
const { rejectDatabaseAccess } = vi.hoisted(() => ({
  rejectDatabaseAccess: () => {
    throw new Error(
      'unit/componentでは実DBを使用できません。モックを定義するかtest:integrationへ分類してください。',
    );
  },
}));

// 未知のhelper・middleware経由でも実SDKのclient生成を許可しない。
vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient: rejectDatabaseAccess,
  SupabaseClient: class {
    constructor() {
      rejectDatabaseAccess();
    }
  },
}));
vi.mock('@supabase/postgrest-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/postgrest-js')>()),
  PostgrestClient: class {
    constructor() {
      rejectDatabaseAccess();
    }
  },
}));
vi.mock('@supabase/ssr', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/ssr')>()),
  createBrowserClient: rejectDatabaseAccess,
  createServerClient: rejectDatabaseAccess,
}));

// 応答が途切れたあとの送り直しを、実際には待たずに行う
vi.mock('@/lib/resendTiming', () => ({
  RESEND_DELAYS_MS: [0, 0],
  RESEND_LIMIT_MS: 10_000,
}));

// 画面からの API の呼び出しを、本物の登録にその場でつなぐ（src/lib/api/__mocks__/client.ts）
vi.mock('@/lib/api/client');

// 保存のあとに画面を取り直す部品（save の refetch）を、ルーターの外枠なしで描けるようにする。
// 取り直しを確かめるテストは、自分で next/navigation を差し替えるか、AppRouterContext を渡す
vi.mock('next/navigation', async (importOriginal) => {
  const [navigation, { AppRouterContext }, { useContext }] = await Promise.all([
    importOriginal<typeof import('next/navigation')>(),
    import('next/dist/shared/lib/app-router-context.shared-runtime'),
    import('react'),
  ]);
  const router = { refresh: () => undefined };
  return {
    ...navigation,
    useRouter: () => useContext(AppRouterContext) ?? router,
  };
});

vi.mock('next/headers', () => ({
  cookies: () => ({ getAll: () => [], set: () => undefined }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: rejectDatabaseAccess,
  createDbClient: rejectDatabaseAccess,
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: rejectDatabaseAccess,
}));
vi.mock('@/__tests__/helpers/testClient', () => ({
  getTestClient: rejectDatabaseAccess,
}));

// ファイル単位で jsdom にしたテスト（`@vitest-environment jsdom`）向けに、jsdom に無い matchMedia を補う。
// どのクエリにも一致しない。vi.resetAllMocks() で消えないよう vi.fn にしない
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  const noop = () => undefined;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    }),
  });
}

// ログインし直したあとの画面は、テストでは描画し直して表す。ページを読み直していないので、
// どの入力も読み直す前に残したものとして扱わせる（src/lib/formDraft.ts）
Object.defineProperty(performance, 'timeOrigin', {
  configurable: true,
  get: () => Number.POSITIVE_INFINITY,
});
