import { QueryClientProvider } from '@tanstack/react-query';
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
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { systems, tags } from '../../_components/ScenarioListPanel/fixtures';
import * as adapter from '../../adapter';
import { scenarioListKeys } from '../../listQuery';
import { scenarioFixture } from '../_components/ScenarioDetailPanel/fixtures';
import { getScenarioDetail } from '../adapter';
import { updateScenarioAction } from './actions';
import ScenarioEditError from './error';
import ScenarioEditPage from './page';

import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { imageFile } from '@/__tests__/helpers/imageFile';
import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { serveUploadRoute } from '@/__tests__/helpers/uploadRoute';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';
import { getCurrentUserId, getCurrentViewer } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { PropsWithChildren } from 'react';
import type { CurrentUserFailure } from '@/lib/currentUser';
import type { ScenarioDetail } from '../interface';

const { push, put, refresh, useAuth } = vi.hoisted(() => ({
  push: vi.fn(),
  put: vi.fn(),
  refresh: vi.fn(),
  useAuth: vi.fn(),
}));
vi.mock('../../adapter');
vi.mock('../adapter');
vi.mock('../../unusedScenarioImage');
// 応答が届かないときだけ差し替える
vi.mock('./actions', { spy: true });
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', async (importActual) => ({
  ...(await importActual<typeof import('next/navigation')>()),
  useRouter: () => ({ push, refresh }),
}));
vi.mock('@/lib/currentUser');
vi.mock('@/lib/storage/scenarioImageBucket', () => ({
  getScenarioImageBucket: () => ({ put }),
}));
// jsdom は画像を読み込めないので、縮小だけを素通しにする。
vi.mock('@/lib/image', () => ({ resizeImage: async (file: File) => file }));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 60_000 });

const IMAGE_URL = 'https://example.com/cover.png';
const SCENARIO: ScenarioDetail = {
  ...scenarioFixture,
  scenarioId: '01KD0000000000000000000001',
  name: '間違えた名前',
  scenarioSystemId: 'coc7',
  createdById: 'viewer',
  handoutType: 'SECRET',
  author: '灯台文庫',
  description: '港町の事件',
  minPlayer: 3,
  maxPlayer: 4,
  minPlaytime: 90,
  maxPlaytime: 300,
  scenarioImageUrl: null,
  distributeUrl: 'https://booth.pm/items/1',
  tags: tags.filter(({ name }) => name === '探索' || name === '和風'),
};
const DETAIL = `/scenarios/${SCENARIO.scenarioId}`;
/** 何も変えずに保存したときに送る中身 */
const UNCHANGED = {
  name: SCENARIO.name,
  scenarioSystemId: 'coc7',
  handoutType: 'SECRET',
  author: '灯台文庫',
  description: '港町の事件',
  minPlayer: 3,
  maxPlayer: 4,
  minPlaytime: 90,
  maxPlaytime: 300,
  distributeUrl: 'https://booth.pm/items/1',
  tagIds: ['exploration', 'japanese'],
};

const FAILURE_MESSAGES = {
  unauthenticated: 'ログインが必要です',
  unregistered:
    'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
  unavailable: VIEWER_UNAVAILABLE_MESSAGE,
} as const;

const signIn = (userId: string, role: 'MEMBER' | 'MODERATOR' = 'MEMBER') =>
  vi.mocked(getCurrentViewer).mockResolvedValue(ok({ userId, role }));
const failViewerOnce = (reason: CurrentUserFailure['reason']) =>
  vi
    .mocked(getCurrentViewer)
    .mockResolvedValueOnce(err({ reason, message: FAILURE_MESSAGES[reason] }));
const serve = (scenario: Partial<ScenarioDetail>) => {
  const row = { ...SCENARIO, ...scenario };
  vi.mocked(getScenarioDetail).mockResolvedValue(ok(row));
  vi.mocked(adapter.getScenarioById).mockResolvedValue(ok(row));
};

const setUp = () => {
  signIn('viewer');
  useAuth.mockReturnValue({
    user: { userId: 'viewer' },
    isAuthenticated: true,
    isNewUser: false,
  });
  serve({});
  vi.mocked(adapter.getAllSystems).mockResolvedValue(ok(systems));
  vi.mocked(adapter.getAllTags).mockResolvedValue(ok(tags));
  vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(ok(null));
  vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(ok(null));
  vi.mocked(adapter.updateScenario).mockResolvedValue(
    ok({ previousImageUrl: null }),
  );
  // jsdom には無いので足す。
  URL.createObjectURL = vi.fn(() => 'blob:http://localhost/cover');
  URL.revokeObjectURL = vi.fn();
  window.localStorage.clear();
};
const tearDown = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);

const forEachCase = createForEachCase({ setUp, tearDown });

const loadPage = (id = SCENARIO.scenarioId) =>
  ScenarioEditPage({ params: Promise.resolve({ id }) });

const openPage = async () => {
  const queryClient = createTestQueryClient();
  const Providers = ({ children }: PropsWithChildren) => (
    <JotaiProvider>
      <QueryClientProvider client={queryClient}>
        <SystemMessage />
        <AuthPromptProvider>{children}</AuthPromptProvider>
      </QueryClientProvider>
    </JotaiProvider>
  );
  render(await loadPage(), { wrapper: Providers });
  return { user: userEvent.setup(), queryClient };
};

const textbox = (name: string) => screen.getByRole('textbox', { name });
const save = () => screen.getByRole('button', { name: '保存する' });
/** 上部のメッセージ。いつもある領域なので、出した文が読み上げられる */
const expectAnnounced = async (message: string | RegExp) =>
  expect(
    (await screen.findByText(message)).closest('[aria-live="polite"]'),
  ).not.toBeNull();
const expectUnchangedInput = () => {
  expect(textbox('シナリオ名')).toHaveValue(SCENARIO.name);
  expect(textbox('作者名')).toHaveValue('灯台文庫');
};
const chooseImage = async (user: ReturnType<typeof userEvent.setup>) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (isNil(input)) throw new Error('画像を選ぶ欄がありません');
  await user.upload(input, imageFile('image/png'));
};
const mockUpload = (response: Response) => {
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(response);
  onTestFinished(() => fetchSpy.mockRestore());
};

describe('編集の画面を開く', () => {
  it(
    '未ログインでは、フォームの代わりにログインが必要なことを表示する',
    { meta: { criteria: ['scenarios.edit.access.guest-login-required'] } },
    async () => {
      failViewerOnce('unauthenticated');
      const { user } = await openPage();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(
        screen.getByText('シナリオを編集するにはログインが必要です'),
      ).toBeVisible();
      expect(screen.queryByRole('form')).toBeNull();
      expect(getScenarioDetail).not.toHaveBeenCalled();
    },
  );

  it(
    '登録者と運営には、フォームを表示する',
    { meta: { criteria: ['scenarios.edit.access.form-for-editors'] } },
    () =>
      forEachCase(
        [() => signIn('viewer'), () => signIn('moderator', 'MODERATOR')],
        async (arrange) => {
          arrange();
          await openPage();
          expect(
            screen.getByRole('form', { name: 'シナリオを編集' }),
          ).toBeVisible();
          expect(save()).toBeEnabled();
        },
      ),
  );

  it(
    '登録者でも運営でもなければ、フォームの代わりに理由と詳細へのリンクを表示する',
    { meta: { criteria: ['scenarios.edit.access.not-allowed-message'] } },
    () =>
      forEachCase(
        [() => signIn('other'), () => failViewerOnce('unregistered')],
        async (arrange) => {
          arrange();
          await openPage();
          expect(
            screen.getByText(
              'このシナリオを編集できるのは、登録した人と運営だけです',
            ),
          ).toBeVisible();
          expect(
            screen.getByRole('link', { name: 'シナリオ詳細に戻る' }),
          ).toHaveAttribute('href', DETAIL);
          expect(screen.queryByRole('form')).toBeNull();
        },
      ),
  );

  it(
    '無いシナリオでは、見つからないことを示す画面に任せる',
    { meta: { criteria: ['scenarios.edit.error.not-found'] } },
    async () => {
      vi.mocked(getScenarioDetail).mockResolvedValue(ok(null));
      await expect(loadPage('missing')).rejects.toThrow(
        'NEXT_HTTP_ERROR_FALLBACK;404',
      );
    },
  );

  it(
    '利用者を確認できないと、ログインの案内もフォームも出さず、確認できなかったことと「再試行」を出す',
    {
      meta: {
        commonEvidence: [
          'scenario-edit-page-viewer-unavailable',
          'scenario-edit-viewer-unavailable-retry',
        ],
      },
    },
    async () => {
      failViewerOnce('unavailable');
      const { user } = await openPage();
      const alert = within(screen.getByRole('alert'));
      expect(alert.getByText(VIEWER_UNAVAILABLE_MESSAGE)).toBeVisible();
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      expect(screen.queryByRole('form')).toBeNull();
      expect(getScenarioDetail).not.toHaveBeenCalled();
      await user.click(alert.getByRole('button', { name: '再試行' }));
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it(
    'シナリオ・ゲームシステム・タグのどれかを読み込めないと、フォームの代わりに理由と「再試行」を出す',
    {
      meta: {
        criteria: ['scenarios.edit.error.load-failed-named'],
        commonEvidence: [
          'scenario-edit-load-failed',
          'scenario-edit-page-load-failed',
        ],
      },
    },
    () =>
      forEachCase(
        [getScenarioDetail, adapter.getAllSystems, adapter.getAllTags],
        async (load) => {
          vi.mocked(load).mockResolvedValueOnce(
            err(new Error('statement timeout')),
          );
          const retry = vi.fn();
          await renderRoute(loadPage, ({ error }) => (
            <ScenarioEditError error={error} retry={retry} />
          ));
          const alert = within(screen.getByRole('alert'));
          expect(
            alert.getByText('シナリオの編集に必要な情報を取得できませんでした'),
          ).toBeVisible();
          expect(screen.queryByText(/statement timeout/)).toBeNull();
          expect(screen.queryByRole('form')).toBeNull();
          await userEvent.click(alert.getByRole('button', { name: '再試行' }));
          expect(retry).toHaveBeenCalledTimes(1);
        },
      ),
  );
});

describe('入力欄', () => {
  it(
    'すべての欄に今の値が入っている',
    { meta: { criteria: ['scenarios.edit.form.prefilled'] } },
    async () => {
      await openPage();
      expect(textbox('シナリオ名')).toHaveValue('間違えた名前');
      expect(
        screen.getByRole('combobox', { name: 'ゲームシステム' }),
      ).toHaveTextContent('クトゥルフ神話TRPG');
      expect(textbox('作者名')).toHaveValue('灯台文庫');
      expect(screen.getByRole('radio', { name: '秘匿' })).toBeChecked();
      expect(textbox('シナリオ概要')).toHaveValue('港町の事件');
      expect(textbox('配布URL')).toHaveValue('https://booth.pm/items/1');
      for (const [name, value] of [
        ['最小プレイ人数', '3'],
        ['最大プレイ人数', '4'],
        // 90分。欄は時間単位の整数で出す
        ['最小プレイ時間（時間）', '2'],
        ['最大プレイ時間（時間）', '5'],
      ] as const)
        expect(screen.getByRole('spinbutton', { name })).toHaveValue(value);
      expect(
        within(screen.getByRole('group', { name: 'タグ' }))
          .getAllByRole('button', { pressed: true })
          .map(({ textContent }) => textContent),
      ).toEqual(['探索', '和風']);
    },
  );

  it(
    '今の表紙の画像と「外す」を表示する',
    { meta: { criteria: ['scenarios.edit.form.thumbnail-current'] } },
    async () => {
      serve({ scenarioImageUrl: IMAGE_URL });
      await openPage();
      expect(
        screen.getByRole('img', { name: 'サムネイル画像のプレビュー' }),
      ).toHaveAttribute('src', IMAGE_URL);
      expect(
        screen.getByRole('button', { name: 'サムネイル画像を外す' }),
      ).toBeVisible();
    },
  );

  it(
    '「キャンセル」と「シナリオ詳細に戻る」は、保存せずに詳細へ戻る',
    { meta: { criteria: ['scenarios.edit.form.cancel'] } },
    async () => {
      const { user } = await openPage();
      await user.type(textbox('シナリオ名'), 'を直した');
      for (const name of ['キャンセル', 'シナリオ詳細に戻る']) {
        const link = screen.getByRole('link', { name });
        expect(link).toHaveAttribute('href', DETAIL);
        // jsdom は移動できないので、既定の動きだけを止める
        link.addEventListener('click', (event) => event.preventDefault());
        await user.click(link);
      }
      expect(adapter.updateScenario).not.toHaveBeenCalled();
    },
  );

  it(
    '「保存する」のそばで規約への同意を、画像の欄で使ってよい画像を示す',
    { meta: { criteria: ['scenarios.edit.form.terms-agreement'] } },
    async () => {
      await openPage();
      expect(save()).toHaveAccessibleDescription(
        /保存すると、\s*利用規約\s*（新しいタブで開く）\s*に同意したものとみなされます。/,
      );
      expect(
        screen.getByText(
          'ご自身で作成した画像か、掲載を許可された画像を使用してください。',
        ),
      ).toBeVisible();
    },
  );
});

describe('保存', () => {
  it(
    '直して保存すると、更新したことを伝えて詳細へ移り、触れていないプレイ時間は元の分数のまま送る',
    {
      meta: {
        criteria: [
          'scenarios.edit.submit.success',
          'scenarios.edit.submit.playtime-kept',
        ],
      },
    },
    async () => {
      const { user, queryClient } = await openPage();
      queryClient.setQueryData(scenarioListKeys.all, 'cached');
      await user.clear(textbox('シナリオ名'));
      await user.type(textbox('シナリオ名'), '深海より還る声');
      await user.click(save());

      expect(await screen.findByText('シナリオを更新しました')).toBeVisible();
      expect(adapter.updateScenario).toHaveBeenCalledExactlyOnceWith(
        SCENARIO.scenarioId,
        expect.objectContaining({ ...UNCHANGED, name: '深海より還る声' }),
      );
      expect(push).toHaveBeenCalledExactlyOnceWith(DETAIL);
      // 開いたことのある一覧も取り直す
      expect(
        queryClient.getQueryState(scenarioListKeys.all)?.isInvalidated,
      ).toBe(true);
    },
  );

  it('画像を変えていないか、外したか、選び直したかを、分けて送る', () =>
    forEachCase(['keep', 'remove', 'replace'] as const, async (change) => {
      serve({ scenarioImageUrl: IMAGE_URL });
      const { user } = await openPage();
      if (change !== 'keep')
        await user.click(
          screen.getByRole('button', { name: 'サムネイル画像を外す' }),
        );
      if (change === 'replace') {
        mockUpload(Response.json({ url: 'https://example.com/new.png' }));
        await chooseImage(user);
      }
      await user.click(save());
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(adapter.updateScenario).toHaveBeenCalledExactlyOnceWith(
        SCENARIO.scenarioId,
        expect.objectContaining(
          {
            keep: { keepsImage: true },
            remove: { keepsImage: false, scenarioImageUrl: undefined },
            replace: {
              keepsImage: false,
              scenarioImageUrl: 'https://example.com/new.png',
            },
          }[change],
        ),
      );
    }));

  it(
    '応答が返るまでボタンを「保存中...」にして、もう一度送らせない',
    {
      meta: {
        criteria: ['scenarios.edit.submit.no-double-submit'],
        commonEvidence: ['scenario-edit-pending'],
      },
    },
    async () => {
      const response =
        Promise.withResolvers<
          Awaited<ReturnType<typeof adapter.updateScenario>>
        >();
      vi.mocked(adapter.updateScenario).mockReturnValue(response.promise);
      const { user } = await openPage();
      await user.click(save());
      const pending = await screen.findByRole('button', {
        name: /保存中\.\.\./,
      });
      expect(pending).toHaveAttribute('aria-disabled', 'true');
      await user.click(pending);
      await act(async () => response.resolve(ok({ previousImageUrl: null })));
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(adapter.updateScenario).toHaveBeenCalledTimes(1);
      expect(save()).toBeEnabled();
    },
  );
});

describe('保存できないとき', () => {
  it(
    'シナリオ名を空にすると、欄の下に理由を出し、欠けている項目を読み上げる',
    {
      meta: {
        criteria: [
          'scenarios.edit.validation.required',
          'scenarios.edit.a11y.submit-blocked-announced',
        ],
      },
    },
    async () => {
      const { user } = await openPage();
      const status = within(screen.getByRole('form')).getByRole('status');
      expect(status).toBeEmptyDOMElement();
      await user.clear(textbox('シナリオ名'));
      await user.click(save());
      expect(await screen.findByText('シナリオ名は必須です')).toBeVisible();
      expect(status).toHaveTextContent(
        '保存できません。シナリオ名を入力してください',
      );
      expect(adapter.updateScenario).not.toHaveBeenCalled();
    },
  );

  it(
    'ほかのシナリオと重なると、入力を保ったまま、欄の下に理由とそのシナリオへのリンクを出す',
    { meta: { criteria: ['scenarios.edit.validation.duplicate-message'] } },
    () =>
      forEachCase(
        [
          {
            duplicateOnce: () =>
              vi
                .mocked(adapter.checkScenarioNameDuplicate)
                .mockResolvedValueOnce(ok('registered')),
            field: 'シナリオ名',
            typed: 'の直し',
            message: '同じシステムに同名のシナリオが既に登録されています',
          },
          {
            duplicateOnce: () =>
              vi
                .mocked(adapter.checkDistributeUrlDuplicate)
                .mockResolvedValueOnce(ok('registered')),
            field: '配布URL',
            typed: '2',
            message: 'この配布URLのシナリオは既に登録されています',
          },
        ],
        async ({ duplicateOnce, field, typed, message }) => {
          duplicateOnce();
          const { user } = await openPage();
          const input = textbox(field);
          const before =
            SCENARIO[field === '配布URL' ? 'distributeUrl' : 'name'];
          await user.type(input, typed);
          await user.click(save());

          expect(await screen.findByText(message)).toBeVisible();
          expect(input).toHaveAccessibleDescription(message);
          expect(input).toHaveValue(`${before}${typed}`);
          expect(
            screen.getByRole('link', { name: /登録済みのシナリオを見る/ }),
          ).toHaveAttribute('href', '/scenarios/registered');
          expect(adapter.updateScenario).not.toHaveBeenCalled();
          expect(push).not.toHaveBeenCalled();
        },
      ),
  );

  it('名前が重なったあとにゲームシステムを変えると、当てはまらなくなった理由とリンクが消える', async () => {
    vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValueOnce(
      ok('registered'),
    );
    const { user } = await openPage();
    const message = '同じシステムに同名のシナリオが既に登録されています';
    await user.type(textbox('シナリオ名'), 'の直し');
    await user.click(save());
    expect(await screen.findByText(message)).toBeVisible();

    await user.click(screen.getByRole('combobox', { name: 'ゲームシステム' }));
    await user.click(
      await screen.findByRole('option', { name: 'エモクロアTRPG' }),
    );
    await waitFor(() => expect(screen.queryByText(message)).toBeNull());
    expect(
      screen.queryByRole('link', { name: /登録済みのシナリオを見る/ }),
    ).toBeNull();
  });

  it(
    'DB の失敗では、入力を保ったまま知らせて、もう一度保存できる',
    {
      meta: {
        criteria: ['scenarios.edit.error.save-failed-named'],
        commonEvidence: ['scenario-edit-save-failed'],
      },
    },
    async () => {
      vi.mocked(adapter.updateScenario).mockResolvedValueOnce(
        err(new Error('connection refused')),
      );
      const { user } = await openPage();
      await user.click(save());
      await expectAnnounced('シナリオを更新できませんでした');
      expect(screen.queryByText(/connection refused/)).toBeNull();
      expect(push).not.toHaveBeenCalled();
      expectUnchangedInput();
      await user.click(await screen.findByRole('button', { name: '保存する' }));
      await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith(DETAIL));
    },
  );

  it(
    '送り直しても応答を受け取れないと、入力を保ったまま、更新できたか確認できなかったことを出す',
    {
      meta: {
        criteria: ['scenarios.edit.error.no-answer'],
        commonEvidence: ['scenario-edit-unknown'],
      },
    },
    async () => {
      vi.mocked(updateScenarioAction)
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const { user } = await openPage();
      await user.click(save());
      await expectAnnounced(
        'サーバーに接続できず、シナリオを更新できたか確認できませんでした',
      );
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();
      expect(push).not.toHaveBeenCalled();
      expectUnchangedInput();
      expect(
        screen.getByRole('link', { name: 'シナリオ詳細に戻る' }),
      ).toHaveAttribute('href', DETAIL);
    },
  );

  it(
    '応答が途切れても、裏で送り直して成功が届けば、更新できたことを知らせて詳細へ移る',
    { meta: { criteria: ['scenarios.edit.error.answer-lost'] } },
    async () => {
      vi.mocked(updateScenarioAction).mockRejectedValueOnce(
        new TypeError('Failed to fetch'),
      );
      const { user } = await openPage();
      await user.click(save());
      await expectAnnounced('シナリオを更新しました');
      expect(adapter.updateScenario).toHaveBeenCalledOnce();
      expect(push).toHaveBeenCalledExactlyOnceWith(DETAIL);
    },
  );

  it(
    '保存のときに利用者を確認できないか、未登録だと、ログインを案内せずに理由を出す',
    { meta: { commonEvidence: ['scenario-edit-viewer-failed'] } },
    () =>
      forEachCase(['unavailable', 'unregistered'] as const, async (reason) => {
        const { user } = await openPage();
        failViewerOnce(reason);
        await user.click(save());
        await expectAnnounced(FAILURE_MESSAGES[reason]);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(adapter.updateScenario).not.toHaveBeenCalled();
        expectUnchangedInput();
        expect(
          await screen.findByRole('button', { name: '保存する' }),
        ).toBeEnabled();
      }),
  );

  it(
    '画像のアップロードに失敗すると、入力を保ったまま知らせ、保存しない',
    { meta: { criteria: ['scenarios.edit.error.upload-failed-named'] } },
    () =>
      forEachCase(
        [
          {
            // 保存先が受け付けなかったとき
            failUpload: () => {
              serveUploadRoute();
              vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
              put.mockRejectedValue(new Error('R2 is unavailable'));
            },
            putCount: 1,
          },
          {
            // サーバーの応答を読めなかったとき
            failUpload: () =>
              mockUpload(new Response('gateway', { status: 502 })),
            putCount: 0,
          },
        ],
        async ({ failUpload, putCount }) => {
          failUpload();
          const { user } = await openPage();
          await chooseImage(user);
          await user.click(save());
          expect(
            await screen.findByText(
              'サムネイル画像をアップロードできませんでした',
            ),
          ).toBeVisible();
          expect(put).toHaveBeenCalledTimes(putCount);
          expectUnchangedInput();
          expect(adapter.updateScenario).not.toHaveBeenCalled();
        },
      ),
  );

  it(
    'ログインが切れると案内を開いて入力を残し、ログインし直して同じ画面を開くと入力が戻って保存できる。画像は今のものを出す',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#scenario-edit',
          'common.login-expired.restore#scenario-edit',
          'common.login-expired.discard#scenario-edit',
        ],
      },
    },
    async () => {
      serve({ scenarioImageUrl: IMAGE_URL });
      const { user } = await openPage();
      await user.type(textbox('シナリオ名'), 'の直し');
      failViewerOnce('unauthenticated');
      await user.click(save());
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(
          'ログインが切れたため、シナリオを更新できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
        ),
      ).toBeVisible();
      expect(screen.queryByText('ログインが必要です')).toBeNull();
      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(textbox('シナリオ名')).toHaveValue('間違えた名前の直し');

      cleanup();
      const replaced = 'https://example.com/replaced.png';
      serve({ scenarioImageUrl: replaced });
      await openPage();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeVisible();
      expect(textbox('シナリオ名')).toHaveValue('間違えた名前の直し');
      expect(
        screen.getByRole('img', { name: 'サムネイル画像のプレビュー' }),
      ).toHaveAttribute('src', replaced);

      // もう一度切れても、同じ画面のままログインし直して保存できれば、残した入力は消える
      failViewerOnce('unauthenticated');
      await user.type(textbox('シナリオ名'), '{Enter}');
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // 入力欄から送信しても、戻り先は送信のボタンになる
      await waitFor(() => expect(save()).toHaveFocus());
      await user.click(save());
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(window.localStorage).toHaveLength(0);
      cleanup();
      await openPage();
      expect(textbox('シナリオ名')).toHaveValue('間違えた名前');
    },
  );

  it(
    '新しい画像を選んでいてログインが切れたら、入力を戻したときに、画像をもう一度選ぶよう知らせる',
    {
      meta: {
        criteria: ['common.login-expired.image-note#scenario-edit-image'],
      },
    },
    async () => {
      mockUpload(
        Response.json({ error: 'ログインが必要です' }, { status: 401 }),
      );
      const { user } = await openPage();
      await chooseImage(user);
      await user.click(save());
      await screen.findByText(/^ログインが切れたため/);

      cleanup();
      await openPage();
      expect(
        await screen.findByText(
          'ログインの前に入力していた内容を戻しました。画像は、もう一度選んでください',
        ),
      ).toBeVisible();
    },
  );
});
