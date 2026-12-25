import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import ScenarioImportPage from './scenarios/import/page';
import ScenarioNewPage from './scenarios/new/page';
import NewSessionPage from './sessions/new/page';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';
import { getCurrentUser } from '@/db/currentUser';
import { err, ok } from '@/types/result';

import type { ReactNode } from 'react';
import type { UserRow } from '@/db/helpers';

const { logError, getUser, maybeSingle, refresh } = vi.hoisted(() => ({
  logError: vi.fn(),
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));
vi.mock('./scenarios/adapter', () => ({
  getAllSystems: async () => ({ success: true, data: [] }),
  getAllTags: async () => ({ success: true, data: [] }),
}));
vi.mock('@/db/currentUser');
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh }),
}));
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: logError }) }));

const FAILURE = '利用者を確認できませんでした。時間をおいて再度お試しください';

const signedIn = { data: { user: { id: 'auth-1' } }, error: null };
const registered = { data: { user_id: 'user-1' }, error: null };

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue(signedIn);
  maybeSingle.mockResolvedValue(registered);
  vi.mocked(getCurrentUser).mockResolvedValue(
    ok({ userId: 'user-1' } as UserRow),
  );
});

const openImportPage = () =>
  ScenarioImportPage({ searchParams: Promise.resolve({}) });

const expectUnavailable = async (title: string) => {
  expect(screen.getByRole('heading', { level: 1, name: title })).toBeVisible();
  const alert = screen.getByRole('alert');
  // 生のエラー文も、ログインの案内も、入力欄も出ない
  expect(document.body.textContent).toBe(`${title}${FAILURE}再試行`);
  expect(screen.queryByRole('textbox')).toBeNull();

  await userEvent
    .setup()
    .click(within(alert).getByRole('button', { name: '再試行' }));
  expect(refresh).toHaveBeenCalledOnce();
  refresh.mockClear();
  cleanup();
};

/** 認証と利用者情報のどちらの問い合わせに失敗しても、同じ表示になることを確かめる */
const expectUnavailableOnFailure = async (
  title: string,
  open: () => Promise<ReactNode>,
) => {
  getUser.mockResolvedValue({
    data: { user: null },
    error: new Error('fetch failed'),
  });
  render(await open());
  await expectUnavailable(title);

  getUser.mockResolvedValue(signedIn);
  maybeSingle.mockResolvedValue({ data: null, error: { message: 'db' } });
  render(await open());
  await expectUnavailable(title);
};

it(
  '利用者を確認できないとき、シナリオの作成ページは、ログインを案内せずに確認できなかったことと再試行を出す',
  {
    meta: {
      criteria: ['auth.viewer.create-page-unavailable'],
      commonEvidence: ['scenario-create-viewer-unavailable'],
    },
  },
  () => expectUnavailableOnFailure('シナリオ登録', ScenarioNewPage),
);

it(
  '利用者を確認できないとき、セッションの作成ページは、ログインを案内せずに確認できなかったことと再試行を出す',
  {
    meta: {
      criteria: ['auth.viewer.create-page-unavailable'],
      commonEvidence: ['session-create-viewer-unavailable'],
    },
  },
  () => expectUnavailableOnFailure('新規セッション', NewSessionPage),
);

it(
  '利用者を確認できないとき、シナリオの読み込みページは、ログインを案内せずに確認できなかったことと再試行を出す',
  {
    meta: {
      criteria: ['auth.viewer.import-page-unavailable'],
      commonEvidence: ['scenario-import-viewer-unavailable'],
    },
  },
  () => expectUnavailableOnFailure('配布ページから読み込む', openImportPage),
);

it('セッションの作成ページは、作成者の情報を取れなかったときも同じ表示にする', async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(err(new Error('db')));

  render(await NewSessionPage());

  await expectUnavailable('新規セッション');
  expect(logError).toHaveBeenCalledOnce();
});

it('初回の登録を終えていない人には、確認できなかったとは出さず、これまでどおり入力欄を出す', async () => {
  maybeSingle.mockResolvedValue({ data: null, error: null });
  vi.mocked(getCurrentUser).mockResolvedValue(ok(null));

  for (const open of [ScenarioNewPage, openImportPage, NewSessionPage]) {
    // 画面の枠が渡すものは要らないので、中身の要素の種類だけを見る
    const page = await open();
    expect(page.type).not.toBe(ViewerUnavailablePage);
    expect(page.type).not.toBe(LoginRequired);
  }
});
