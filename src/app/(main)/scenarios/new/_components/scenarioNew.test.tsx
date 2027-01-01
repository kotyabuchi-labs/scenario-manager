import { AuthSessionMissingError } from '@supabase/supabase-js';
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
import ScenarioNewError from '../error';
import ScenarioNewPage from '../page';

import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { imageFile } from '@/__tests__/helpers/imageFile';
import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { serveUploadRoute } from '@/__tests__/helpers/uploadRoute';
import { AuthPopupListener } from '@/app/(main)/_components/MainLayoutContent/AuthPopupListener';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { userFacingError } from '@/lib/actionFailure';
import { AUTH_FLOW_ID_KEY, AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';
import { err, ok, type Result } from '@/types/result';

import type { PropsWithChildren } from 'react';

const { push, put, refresh, useAuth, getUser, maybeSingle, signInWithOAuth } =
  vi.hoisted(() => ({
    push: vi.fn(),
    put: vi.fn(),
    refresh: vi.fn(),
    useAuth: vi.fn(),
    getUser: vi.fn(),
    maybeSingle: vi.fn(),
    signInWithOAuth: vi.fn(),
  }));
vi.mock('../../adapter');
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', async (importActual) => ({
  ...(await importActual<typeof import('next/navigation')>()),
  useRouter: () => ({ push, refresh }),
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ select: () => ({ maybeSingle }) }),
  }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));
vi.mock('@/lib/storage/scenarioImageBucket', () => ({
  getScenarioImageBucket: () => ({ put }),
}));
// jsdom は画像を読み込めないので、縮小だけを素通しにする。
vi.mock('@/lib/image', () => ({ resizeImage: async (file: File) => file }));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
// 1つの test の中で画面を何度か作り直すものもあるので、余裕を持たせる。
vi.setConfig({ testTimeout: 60_000 });

/** 最後に登録したシナリオの、画面が決めた ID */
const sentId = () => vi.mocked(adapter.createScenario).mock.lastCall?.[0];
const PREVIEW_URL = 'blob:http://localhost/cover';
const IMAGE_REJECTED =
  'JPEG・PNG・WebP・GIF形式の5MB以下の画像を選んでください';

const setUp = () => {
  getUser.mockResolvedValue({ data: { user: { id: 'auth' } }, error: null });
  maybeSingle.mockResolvedValue({
    data: { user_id: 'viewer' },
    error: null,
  });
  useAuth.mockReturnValue({ isAuthenticated: true, isNewUser: false });
  signInWithOAuth.mockResolvedValue({ data: { url: null }, error: null });
  vi.mocked(adapter.getAllSystems).mockResolvedValue(ok(systems));
  vi.mocked(adapter.getAllTags).mockResolvedValue(ok(tags));
  vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(ok(null));
  vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(ok(null));
  vi.mocked(adapter.createScenario).mockResolvedValue(ok(undefined));
  // jsdom には無いので足す。
  URL.createObjectURL = vi.fn(() => PREVIEW_URL);
  URL.revokeObjectURL = vi.fn();
  window.sessionStorage.clear();
};
const tearDown = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);

const forEachCase = createForEachCase({ setUp, tearDown });

const Providers = ({ children }: PropsWithChildren) => {
  return (
    <JotaiProvider>
      <QueryClientProvider client={createTestQueryClient()}>
        <SystemMessage />
        <AuthPopupListener />
        <AuthPromptProvider>{children}</AuthPromptProvider>
      </QueryClientProvider>
    </JotaiProvider>
  );
};

const openForm = async () => {
  render(<Providers>{await ScenarioNewPage()}</Providers>);
  // 種類の合わないファイルも選べるよう、選ぶ画面の絞り込みを通さない。
  return userEvent.setup({ applyAccept: false });
};
type User = Awaited<ReturnType<typeof openForm>>;

const textbox = (name: string) => screen.getByRole('textbox', { name });
const system = () => screen.getByRole('combobox', { name: 'ゲームシステム' });
const handout = () =>
  screen.getByRole('radiogroup', { name: 'ハンドアウト形式' });
const number = (name: string) => screen.getByRole('spinbutton', { name });
const submit = () => screen.getByRole('button', { name: '登録する' });
const submitStatus = () =>
  within(screen.getByRole('form', { name: 'シナリオを登録' })).getByRole(
    'status',
  );
const preview = () =>
  within(screen.getByRole('complementary', { name: '一覧での見え方' }));
const tocItem = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: '目次' })).getByRole('link', {
    name,
  });

const fillName = (user: User, name = '深海より還る声') =>
  user.type(textbox('シナリオ名'), name);
const selectSystem = async (user: User) => {
  await user.click(system());
  await user.click(
    await screen.findByRole('option', { name: 'クトゥルフ神話TRPG' }),
  );
};
const selectHandout = (user: User) =>
  user.click(within(handout()).getByRole('radio', { name: '秘匿' }));
const fillRequired = async (user: User) => {
  await fillName(user);
  await selectSystem(user);
  await selectHandout(user);
};

const PLAY_RANGES = [
  '最小プレイ人数',
  '最大プレイ人数',
  '最小プレイ時間（時間）',
  '最大プレイ時間（時間）',
];

const createImage = (type = 'image/png', size = 10) =>
  new File([new Uint8Array(size)], `cover.${type.split('/')[1]}`, { type });
const chooseImage = async (user: User, file: File) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (isNil(input)) throw new Error('画像を選ぶ欄がありません');
  await user.upload(input, file);
};
const imagePreview = () =>
  screen.queryByRole('img', { name: 'サムネイル画像のプレビュー' });

describe('ログインの案内', () => {
  const openAsGuest = async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });
    useAuth.mockReturnValue({ isAuthenticated: false, isNewUser: false });
    return openForm();
  };

  it(
    '未ログインでは、フォームの代わりにログインが必要なことを表示する',
    { meta: { criteria: ['scenarios.new.access.guest-login-required'] } },
    async () => {
      const user = await openAsGuest();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(
        screen.getByText('シナリオを登録するにはログインが必要です'),
      ).toBeVisible();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: '登録する' })).toBeNull();
    },
  );

  it(
    '未ログインの案内からログインすると、登録の画面に戻る',
    { meta: { criteria: ['scenarios.new.access.guest-return-after-login'] } },
    async () => {
      window.history.replaceState(null, '', '/scenarios/new');
      onTestFinished(() => window.history.replaceState(null, '', '/'));
      const user = await openAsGuest();
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Discordで続ける',
        }),
      );
      expect(signInWithOAuth).toHaveBeenCalledTimes(1);
      expect(window.sessionStorage.getItem(AUTH_RETURN_TO_KEY)).toBe(
        '/scenarios/new',
      );

      // ログインのポップアップから届く、成功の知らせ
      const channel = new BroadcastChannel('auth');
      channel.postMessage({
        type: 'success',
        redirectTo: '/home',
        isNewUser: false,
        flow: {
          id: window.sessionStorage.getItem(AUTH_FLOW_ID_KEY),
          provider: 'discord',
          isPopup: true,
          linkFrom: null,
        },
      });
      channel.close();
      await waitFor(() =>
        expect(push).toHaveBeenCalledExactlyOnceWith('/scenarios/new'),
      );
    },
  );
});

describe('読み込みの失敗', () => {
  const LOAD_FAILED = err(new Error('statement timeout'));

  it(
    'ゲームシステムかタグを読み込めないと、フォームの代わりに理由と「再試行」を出し、押すと読み込み直す',
    {
      meta: {
        criteria: ['scenarios.new.error.load-failed-named'],
        commonEvidence: ['scenario-new-load-failed'],
      },
    },
    () =>
      forEachCase(
        [
          () =>
            vi.mocked(adapter.getAllSystems).mockResolvedValueOnce(LOAD_FAILED),
          () =>
            vi.mocked(adapter.getAllTags).mockResolvedValueOnce(LOAD_FAILED),
        ],
        async (failOnce) => {
          failOnce();
          const retry = vi.fn();
          await renderRoute(ScenarioNewPage, ({ error }) => (
            <ScenarioNewError error={error} retry={retry} />
          ));

          const alert = within(screen.getByRole('alert'));
          expect(
            alert.getByText('システムとタグの一覧を取得できませんでした'),
          ).toBeVisible();
          expect(screen.queryByText(/statement timeout/)).toBeNull();
          expect(screen.queryByRole('form')).toBeNull();
          await userEvent.click(alert.getByRole('button', { name: '再試行' }));
          expect(retry).toHaveBeenCalledTimes(1);
        },
      ),
  );
});

describe('入力とプレビュー', () => {
  it(
    '開いた直後は、選ぶ項目は未選択で、人数と時間は空になっている',
    { meta: { criteria: ['scenarios.new.form.initial-empty'] } },
    async () => {
      await openForm();
      expect(system()).toHaveTextContent(/^選択してください/);
      const options = within(handout()).getAllByRole('radio');
      expect(options).toHaveLength(3);
      for (const option of options) expect(option).not.toBeChecked();
      for (const name of PLAY_RANGES) expect(number(name)).toHaveValue('');
    },
  );

  it(
    '必須の3つがそろったときだけ、目次の「基本」を完了にする',
    { meta: { criteria: ['scenarios.new.form.basic-complete'] } },
    () =>
      forEachCase([0, 1, 2], async (last) => {
        const user = await openForm();
        const steps = [fillName, selectSystem, selectHandout];
        for (const [index, step] of steps.entries())
          if (index !== last) await step(user);
        expect(tocItem(/基本/)).toHaveAccessibleName('基本必須');
        await steps[last]?.(user);
        expect(tocItem(/基本/)).toHaveAccessibleName('完了基本必須');
      }),
  );

  it(
    '概要の欄の下に、入力した文字数と上限を表示する',
    { meta: { criteria: ['scenarios.new.form.description-counter'] } },
    async () => {
      const user = await openForm();
      const description = textbox('シナリオ概要');
      expect(screen.getByText('0 / 2000')).toBeVisible();
      await user.type(description, '港町の事件');
      expect(screen.getByText('5 / 2000')).toBeVisible();
      expect(description).toHaveAccessibleDescription('5 / 2000');
    },
  );

  it(
    'タグは押すたびに切り替わり、いくつでも選べる',
    { meta: { criteria: ['scenarios.new.form.tags-multiple'] } },
    async () => {
      const user = await openForm();
      const group = within(screen.getByRole('group', { name: 'タグ' }));
      const chips = group.getAllByRole('button');
      expect(chips).toHaveLength(tags.length);
      for (const chip of chips) {
        expect(chip).toHaveAttribute('aria-pressed', 'false');
        await user.click(chip);
      }
      for (const chip of chips)
        expect(chip).toHaveAttribute('aria-pressed', 'true');

      await user.click(group.getByRole('button', { name: '青春' }));
      expect(
        chips
          .filter((chip) => chip.getAttribute('aria-pressed') === 'false')
          .map(({ textContent }) => textContent),
      ).toEqual(['青春']);
    },
  );

  it(
    '人数と時間に範囲の外の値を入れて欄を離れると、近い方の端に直す',
    { meta: { criteria: ['scenarios.new.form.range-clamp'] } },
    async () => {
      const user = await openForm();
      for (const name of PLAY_RANGES) {
        const max = name.includes('人数') ? '20' : '48';
        const above = String(Number(max) + 1);
        for (const [typed, expected] of [
          ['0', '1'],
          [above, max],
          ['1', '1'],
          [max, max],
        ] as const) {
          await user.clear(number(name));
          await user.type(number(name), typed);
          await user.tab();
          await waitFor(() => expect(number(name)).toHaveValue(expected));
        }
      }
    },
  );

  it(
    '表紙の画像を選ぶとプレビューと「外す」を出し、外すと選ぶ前の表示に戻す',
    {
      meta: {
        criteria: [
          'scenarios.new.form.thumbnail-preview',
          'scenarios.new.form.thumbnail-remove',
        ],
      },
    },
    async () => {
      const user = await openForm();
      const chooser = () =>
        screen.queryByRole('button', { name: /画像を選ぶ/ });
      const remove = () =>
        screen.queryByRole('button', { name: 'サムネイル画像を外す' });
      expect(chooser()).toBeVisible();
      expect(remove()).toBeNull();

      const file = createImage();
      await chooseImage(user, file);
      await waitFor(() =>
        expect(imagePreview()).toHaveAttribute('src', PREVIEW_URL),
      );
      expect(URL.createObjectURL).toHaveBeenCalledWith(file);
      expect(remove()).toHaveTextContent('外す');
      expect(chooser()).toBeNull();

      await user.click(
        screen.getByRole('button', { name: 'サムネイル画像を外す' }),
      );
      expect(imagePreview()).toBeNull();
      expect(remove()).toBeNull();
      expect(chooser()).toBeVisible();
    },
  );

  it(
    '「登録する」のそばで、規約への同意と使ってよい画像を示し、入力を残したまま規約を新しいタブで開ける',
    {
      meta: {
        criteria: [
          'scenarios.new.submit.terms-agreement',
          'scenarios.new.submit.image-usage-note',
        ],
      },
    },
    async () => {
      const user = await openForm();
      await fillName(user);
      const description = submit().getAttribute('aria-describedby') ?? '';
      const note = description
        .split(' ')
        .map((id) => document.getElementById(id))
        .find((element) => element?.textContent?.includes('利用規約'));
      expect(note).toBeVisible();
      expect(note).toHaveTextContent(
        '登録すると、利用規約（新しいタブで開く）に同意したものとみなされます。',
      );
      expect(
        screen.getByText(
          'ご自身で作成した画像か、掲載を許可された画像を使用してください。',
        ),
      ).toBeVisible();

      const terms = screen.getByRole('link', {
        name: '利用規約（新しいタブで開く）',
      });
      expect(note).toContainElement(terms);
      expect(terms).toHaveAttribute('href', '/terms');
      expect(terms).toHaveAttribute('target', '_blank');
      // jsdom は移動できないので、既定の動きだけを止める
      terms.addEventListener('click', (event) => event.preventDefault());
      await user.click(terms);
      expect(push).not.toHaveBeenCalled();
      expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
    },
  );

  it(
    '入力を変えるたびに、「一覧での見え方」のカードに反映する',
    { meta: { criteria: ['scenarios.new.form.list-preview'] } },
    async () => {
      const user = await openForm();
      const title = () => preview().getByRole('heading', { level: 3 });
      await fillName(user, '深海');
      expect(title()).toHaveTextContent(/^深海$/);
      await fillName(user, 'より');
      expect(title()).toHaveTextContent(/^深海より$/);

      await selectSystem(user);
      expect(preview().getByText('クトゥルフ神話TRPG')).toBeVisible();

      await user.type(number('最小プレイ人数'), '3');
      await user.type(number('最大プレイ人数'), '4');
      expect(preview().getByText(/3[〜~-]4人/)).toBeVisible();
      await user.type(number('最小プレイ時間（時間）'), '5');
      await user.type(number('最大プレイ時間（時間）'), '7');
      expect(preview().getByText(/5[〜~-]7(時間|h)/)).toBeVisible();

      const tag = screen.getByRole('button', { name: '和風' });
      await user.click(tag);
      expect(preview().getByText('和風')).toBeVisible();
      await user.click(tag);
      expect(preview().queryByText('和風')).toBeNull();

      const image = () =>
        screen
          .getByRole('complementary', { name: '一覧での見え方' })
          .querySelector('img');
      expect(image()).toBeNull();
      await chooseImage(user, createImage());
      await waitFor(() => expect(image()).toHaveAttribute('src', PREVIEW_URL));
      await user.click(
        screen.getByRole('button', { name: 'サムネイル画像を外す' }),
      );
      expect(image()).toBeNull();

      await user.clear(number('最大プレイ人数'));
      await user.type(number('最大プレイ人数'), '6');
      expect(preview().getByText(/3[〜~-]6人/)).toBeVisible();
    },
  );
});

describe('登録', () => {
  it(
    '必須の項目を入れて登録すると、登録できたことを伝えて詳細へ移る',
    {
      meta: {
        criteria: [
          'scenarios.new.submit.success',
          'scenarios.new.submit.required-only',
        ],
      },
    },
    async () => {
      const user = await openForm();
      await fillRequired(user);
      await user.click(submit());
      expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
      expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        'viewer',
        expect.objectContaining({
          name: '深海より還る声',
          scenarioSystemId: 'coc7',
          handoutType: 'SECRET',
        }),
      );
      expect(push).toHaveBeenCalledExactlyOnceWith(`/scenarios/${sentId()}`);
    },
  );

  it(
    '応答が返るまでボタンを「登録中...」にして、もう一度送らせない',
    { meta: { criteria: ['scenarios.new.submit.no-double-submit'] } },
    async () => {
      const response = Promise.withResolvers<Result<void>>();
      vi.mocked(adapter.createScenario).mockReturnValue(response.promise);
      const user = await openForm();
      await fillRequired(user);
      await user.click(submit());
      const pending = await screen.findByRole('button', {
        name: /登録中\.\.\./,
      });
      expect(pending).toHaveAttribute('aria-disabled', 'true');
      await user.click(pending);
      await user.type(textbox('シナリオ名'), '{Enter}');
      await act(async () => response.resolve(ok(undefined)));
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(adapter.createScenario).toHaveBeenCalledTimes(1);
      expect(submit()).toBeEnabled();
    },
  );
});

describe('登録の失敗', () => {
  const LIMIT_MESSAGE =
    'いまはこれ以上シナリオを登録できません。1時間たつと、また登録できます。';

  it(
    '保存に失敗すると、入力を保ったまま知らせて、もう一度登録できる',
    { meta: { criteria: ['scenarios.new.error.save-failed-named'] } },
    () =>
      forEachCase(
        [
          () =>
            vi
              .mocked(adapter.createScenario)
              .mockResolvedValueOnce(err(new Error('connection refused'))),
          () =>
            vi
              .mocked(adapter.checkScenarioNameDuplicate)
              .mockResolvedValueOnce(err(new Error('connection refused'))),
        ],
        async (failOnce) => {
          failOnce();
          const user = await openForm();
          await fillRequired(user);
          await user.type(textbox('作者名'), '灯台文庫');
          await user.click(submit());

          expect(
            await screen.findByText('シナリオを登録できませんでした'),
          ).toBeVisible();
          expect(screen.queryByText(/connection refused/)).toBeNull();
          expect(push).not.toHaveBeenCalled();
          expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
          expect(system()).toHaveTextContent('クトゥルフ神話TRPG');
          expect(
            within(handout()).getByRole('radio', { name: '秘匿' }),
          ).toBeChecked();
          expect(textbox('作者名')).toHaveValue('灯台文庫');

          await user.click(
            await screen.findByRole('button', { name: '登録する' }),
          );
          await waitFor(() =>
            expect(push).toHaveBeenCalledExactlyOnceWith(
              `/scenarios/${sentId()}`,
            ),
          );
        },
      ),
  );

  it(
    '回数の上限に達していると、入力を保ったままいつまた登録できるかを知らせ、件数は出さない',
    { meta: { criteria: ['scenarios.new.error.limit-reached-until'] } },
    async () => {
      vi.mocked(adapter.createScenario).mockResolvedValue(
        err(userFacingError(LIMIT_MESSAGE)),
      );
      const user = await openForm();
      await fillRequired(user);
      await user.click(submit());

      const message = await screen.findByText(LIMIT_MESSAGE);
      expect(message).toBeVisible();
      expect(message.textContent).toBe(LIMIT_MESSAGE);
      expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
      expect(push).not.toHaveBeenCalled();
    },
  );

  it(
    '画像のアップロードに失敗すると、入力を保ったまま知らせ、登録しない',
    { meta: { criteria: ['scenarios.new.error.upload-failed-named'] } },
    async () => {
      serveUploadRoute();
      put.mockRejectedValue(new Error('R2 is unavailable'));
      const user = await openForm();
      await fillRequired(user);
      await chooseImage(user, imageFile('image/png'));
      await user.click(submit());

      expect(
        await screen.findByText('サムネイル画像をアップロードできませんでした'),
      ).toBeVisible();
      expect(put).toHaveBeenCalledOnce();
      expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
      expect(system()).toHaveTextContent('クトゥルフ神話TRPG');
      expect(
        within(handout()).getByRole('radio', { name: '秘匿' }),
      ).toBeChecked();
      expect(imagePreview()).toBeVisible();
      expect(adapter.createScenario).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    },
  );

  it('応答を受け取れないまま同じ入力で登録し直すと、画像を送り直さず、同じ ID と画像で送る', async () => {
    serveUploadRoute();
    vi.mocked(adapter.createScenario).mockRejectedValue(new Error('切断'));
    const user = await openForm();
    await fillRequired(user);
    await chooseImage(user, imageFile('image/png'));
    await user.click(submit());
    const unknown =
      'サーバーに接続できず、シナリオを登録できたか確認できませんでした';
    expect(await screen.findByText(unknown)).toBeVisible();
    const [first] = vi.mocked(adapter.createScenario).mock.calls;

    vi.mocked(adapter.createScenario)
      .mockClear()
      .mockResolvedValue(ok(undefined));
    await user.click(await screen.findByRole('button', { name: '登録する' }));
    expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
    expect(vi.mocked(adapter.createScenario).mock.calls).toEqual([first]);
    expect(first?.[2].scenarioImageUrl).toBeTruthy();
    expect(put).toHaveBeenCalledOnce();
  });

  it('応答を受け取れないまま画像だけを替えて登録し直すと、新しい画像を送り、新しい登録にする', async () => {
    serveUploadRoute();
    vi.mocked(adapter.createScenario).mockRejectedValue(new Error('切断'));
    const user = await openForm();
    await fillRequired(user);
    await chooseImage(user, imageFile('image/png'));
    await user.click(submit());
    expect(await screen.findByText(/登録できたか確認できません/)).toBeVisible();
    const first = sentId();

    vi.mocked(adapter.createScenario).mockResolvedValue(ok(undefined));
    await user.click(
      screen.getByRole('button', { name: 'サムネイル画像を外す' }),
    );
    await chooseImage(user, imageFile('image/png'));
    await user.click(await screen.findByRole('button', { name: '登録する' }));
    expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
    expect(put).toHaveBeenCalledTimes(2);
    expect(sentId()).not.toBe(first);
  });

  it(
    '登録し直すと前の失敗が消え、また失敗しても1つだけ出て、登録できたら成功だけを知らせる',
    { meta: { criteria: ['common.notice.retry-replaces#scenario-create'] } },
    async () => {
      const user = await openForm();
      await fillRequired(user);
      vi.mocked(adapter.createScenario).mockResolvedValueOnce(
        err(new Error('statement timeout')),
      );
      await user.click(submit());
      const failure = 'シナリオを登録できませんでした';
      expect(await screen.findByText(failure)).toBeVisible();

      const retry = Promise.withResolvers<Result<void>>();
      vi.mocked(adapter.createScenario).mockReturnValueOnce(retry.promise);
      await user.click(await screen.findByRole('button', { name: '登録する' }));
      await waitFor(() =>
        expect(adapter.createScenario).toHaveBeenCalledTimes(2),
      );
      expect(screen.queryByText(failure)).toBeNull();

      await act(async () => retry.resolve(err(new Error('statement timeout'))));
      expect(await screen.findAllByText(failure)).toHaveLength(1);

      await user.click(await screen.findByRole('button', { name: '登録する' }));
      expect(await screen.findByText('シナリオを登録しました')).toBeVisible();
      expect(screen.queryByText(failure)).toBeNull();
    },
  );

  it('利用者を確認できないと、ログインを促さずに、そのことを知らせる', async () => {
    const user = await openForm();
    await fillRequired(user);
    getUser.mockResolvedValue({
      data: { user: null },
      error: new Error('fetch failed'),
    });
    await user.click(submit());

    expect(
      await screen.findByText('利用者を確認できませんでした'),
    ).toBeVisible();
    expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
    expect(adapter.createScenario).not.toHaveBeenCalled();
  });
});

describe('登録済みのシナリオとの重複', () => {
  const expectDuplicate = async (field: HTMLElement, message: string) => {
    expect(await screen.findByText(message)).toBeVisible();
    expect(field).toHaveAccessibleDescription(message);
    await waitFor(() => expect(field).toHaveFocus());
    const link = screen.getByRole('link', { name: /登録済みのシナリオを見る/ });
    expect(link).toHaveAttribute('href', '/scenarios/registered');
    expect(link).toHaveAttribute('target', '_blank');
    expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
    expect(adapter.createScenario).not.toHaveBeenCalled();
  };

  it(
    '名前が重なると、欄の下に理由と登録済みのシナリオへのリンクを出し、名前を直すと消える',
    { meta: { criteria: ['scenarios.new.validation.duplicate-name'] } },
    async () => {
      vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(
        ok('registered'),
      );
      const user = await openForm();
      await fillRequired(user);
      await user.click(submit());
      await expectDuplicate(
        textbox('シナリオ名'),
        '同じシステムに同名のシナリオが既に登録されています',
      );

      await user.type(textbox('シナリオ名'), '2');
      await waitFor(() =>
        expect(
          screen.queryByRole('link', { name: /登録済みのシナリオを見る/ }),
        ).toBeNull(),
      );
    },
  );

  it(
    '配布URLが重なると、配布URLの欄の下に理由と登録済みのシナリオへのリンクを出す',
    { meta: { criteria: ['scenarios.new.validation.duplicate-url'] } },
    async () => {
      vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(
        ok('registered'),
      );
      const user = await openForm();
      await fillRequired(user);
      await user.type(textbox('配布URL'), 'https://booth.pm/items/1');
      await user.click(submit());
      await expectDuplicate(
        textbox('配布URL'),
        'この配布URLのシナリオは既に登録されています',
      );
    },
  );
});

describe('登録のときのログイン切れ', () => {
  const EXPIRED =
    'ログインが切れたため、シナリオを登録できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。';
  const RESTORED = 'ログインの前に入力していた内容を戻しました';
  const signIn = (userId: string) =>
    useAuth.mockReturnValue({
      user: { userId },
      isAuthenticated: true,
      isNewUser: false,
    });
  beforeEach(() => {
    window.localStorage.clear();
    signIn('viewer');
  });

  const expireOnce = () =>
    getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

  it(
    '上部の知らせの代わりにログインの案内を開いて入力を残し、ログインし直して画面を開くと入力が戻って登録できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#scenario-new',
          'common.login-expired.restore#scenario-new',
          'common.login-expired.discard#scenario-new',
        ],
      },
    },
    async () => {
      const user = await openForm();
      await fillRequired(user);
      await user.type(textbox('作者名'), '灯台文庫');
      const expectInput = () => {
        expect(textbox('シナリオ名')).toHaveValue('深海より還る声');
        expect(system()).toHaveTextContent('クトゥルフ神話TRPG');
        expect(
          within(handout()).getByRole('radio', { name: '秘匿' }),
        ).toBeChecked();
        expect(textbox('作者名')).toHaveValue('灯台文庫');
      };
      expireOnce();
      await user.click(submit());

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(EXPIRED)).toBeVisible();
      expect(screen.queryByText('ログインが必要です')).toBeNull();
      await user.click(within(dialog).getByRole('button', { name: '閉じる' }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expectInput();

      cleanup();
      await openForm();
      expect(await screen.findByText(RESTORED)).toBeVisible();
      expectInput();

      // もう一度切れても、同じ画面のままログインし直して登録できれば、残した入力は消える
      expireOnce();
      await user.type(textbox('シナリオ名'), '{Enter}');
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // 入力欄から送信しても、戻り先は送信のボタンになる
      await waitFor(() => expect(submit()).toHaveFocus());
      await user.click(submit());
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(adapter.createScenario).toHaveBeenCalledTimes(1);
      expect(window.localStorage).toHaveLength(0);
      cleanup();
      await openForm();
      expect(textbox('シナリオ名')).toHaveValue('');
    },
  );

  it(
    '画像を選んでいたときは、画像をもう一度選ぶよう知らせる',
    { meta: { criteria: ['common.login-expired.image-note#scenario-image'] } },
    async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          Response.json({ error: 'ログインが必要です' }, { status: 401 }),
        );
      onTestFinished(() => fetchSpy.mockRestore());
      const user = await openForm();
      await fillRequired(user);
      await chooseImage(user, createImage());
      await user.click(submit());
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(EXPIRED)).toBeVisible();

      cleanup();
      await openForm();
      expect(
        await screen.findByText(`${RESTORED}。画像は、もう一度選んでください`),
      ).toBeVisible();
      expect(imagePreview()).toBeNull();
    },
  );

  it('ほかの人がログインしたときは、入力を戻さない', async () => {
    const user = await openForm();
    await fillRequired(user);
    expireOnce();
    await user.click(submit());
    await screen.findByRole('dialog');

    cleanup();
    signIn('other');
    await openForm();
    expect(textbox('シナリオ名')).toHaveValue('');
    expect(screen.queryByText(RESTORED)).toBeNull();
  });
});

describe('入力の検証', () => {
  const REQUIRED = [
    {
      fill: fillName,
      label: 'シナリオ名',
      field: () => textbox('シナリオ名'),
      message: 'シナリオ名は必須です',
    },
    {
      fill: selectSystem,
      label: 'ゲームシステム',
      field: system,
      message: 'システムを選択してください',
    },
    {
      fill: selectHandout,
      label: 'ハンドアウト形式',
      field: handout,
      message: 'ハンドアウト形式を選択してください',
    },
  ];

  it(
    '必須の項目が欠けていると、その欄だけに理由を出し、欠けている項目を読み上げる',
    {
      meta: {
        criteria: [
          'scenarios.new.validation.required',
          'scenarios.new.a11y.submit-blocked-announced',
          'scenarios.new.a11y.error-described',
        ],
      },
    },
    () =>
      forEachCase([[0], [1], [2], [0, 1, 2]], async (missing) => {
        const user = await openForm();
        for (const [index, { fill }] of REQUIRED.entries())
          if (!missing.includes(index)) await fill(user);
        // 読み上げられるのは、送信の前からある空のライブ領域に文言が入ったときだけ。
        const status = submitStatus();
        expect(status).toBeEmptyDOMElement();
        await user.click(submit());
        const labels = REQUIRED.filter((_, index) => missing.includes(index));
        expect(status).toHaveTextContent(
          `登録できません。${labels.map(({ label }) => label).join('・')}を入力してください`,
        );
        for (const [index, { field, message }] of REQUIRED.entries())
          if (missing.includes(index)) {
            expect(await screen.findByText(message)).toBeVisible();
            expect(field()).toHaveAccessibleDescription(message);
          } else expect(screen.queryByText(message)).toBeNull();
        expect(adapter.createScenario).not.toHaveBeenCalled();
      }),
  );

  it(
    'シナリオ名が空白だけだと、名前が無いものとして理由を出し、登録しない',
    { meta: { criteria: ['scenarios.new.validation.name-blank'] } },
    async () => {
      const user = await openForm();
      await fillName(user, ' 　');
      await selectSystem(user);
      await selectHandout(user);
      const message = 'シナリオ名は必須です';
      expect(submit()).toHaveAttribute('aria-disabled', 'true');
      await user.click(submit());
      expect(await screen.findByText(message)).toBeVisible();
      expect(textbox('シナリオ名')).toHaveAccessibleDescription(message);
      expect(submitStatus()).toHaveTextContent(
        '登録できません。シナリオ名を入力してください',
      );
      expect(adapter.createScenario).not.toHaveBeenCalled();
    },
  );

  it(
    '作者名が空白だけなら、空のまま登録する',
    { meta: { criteria: ['scenarios.new.validation.optional-blank-author'] } },
    () =>
      forEachCase(
        [
          { typed: ' 　', author: undefined },
          { typed: '灯台文庫', author: '灯台文庫' },
        ],
        async ({ typed, author }) => {
          const user = await openForm();
          await fillRequired(user);
          await user.type(textbox('作者名'), typed);
          await user.click(submit());
          await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
          expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
            expect.any(String),
            'viewer',
            expect.objectContaining({ author }),
          );
        },
      ),
  );

  it(
    '概要が空白だけなら、空のまま登録する',
    {
      meta: {
        criteria: ['scenarios.new.validation.optional-blank-description'],
      },
    },
    () =>
      forEachCase(
        [
          { typed: ' 　', description: undefined },
          { typed: '灯台の夜', description: '灯台の夜' },
        ],
        async ({ typed, description }) => {
          const user = await openForm();
          await fillRequired(user);
          await user.type(textbox('シナリオ概要'), typed);
          await user.click(submit());
          await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
          expect(adapter.createScenario).toHaveBeenCalledExactlyOnceWith(
            expect.any(String),
            'viewer',
            expect.objectContaining({ description }),
          );
        },
      ),
  );

  it(
    '最小が最大より大きいと、欄の下に理由を出して登録しない',
    {
      meta: {
        criteria: [
          'scenarios.new.validation.min-max-order',
          'scenarios.new.a11y.error-described',
        ],
      },
    },
    () =>
      forEachCase(
        [
          {
            min: '最小プレイ人数',
            max: '最大プレイ人数',
            message: '最小プレイ人数は最大プレイ人数以下にしてください',
          },
          {
            min: '最小プレイ時間（時間）',
            max: '最大プレイ時間（時間）',
            message: '最小プレイ時間は最大プレイ時間以下にしてください',
          },
        ],
        async ({ min, max, message }) => {
          const user = await openForm();
          await fillRequired(user);
          await user.type(number(min), '5');
          await user.type(number(max), '4');
          await user.click(submit());
          expect(await screen.findByText(message)).toBeVisible();
          expect(number(min)).toHaveAccessibleDescription(message);
          expect(adapter.createScenario).not.toHaveBeenCalled();
        },
      ),
  );

  it(
    '配布URLが URL の形でないと、欄の下に理由を出して登録しない',
    {
      meta: {
        criteria: [
          'scenarios.new.validation.url-format',
          'scenarios.new.a11y.error-described',
        ],
      },
    },
    async () => {
      const user = await openForm();
      await fillRequired(user);
      await user.type(textbox('配布URL'), 'booth の 123');
      await user.click(submit());
      const message = '配布URLは有効なURL形式で入力してください';
      expect(await screen.findByText(message)).toBeVisible();
      expect(textbox('配布URL')).toHaveAccessibleDescription(message);
      expect(adapter.createScenario).not.toHaveBeenCalled();
    },
  );

  it(
    '対応していない形式や5MBを超える画像は選ばせず、理由を出す',
    {
      meta: {
        criteria: [
          'scenarios.new.validation.image-type-message',
          'scenarios.new.validation.image-size-message',
          'scenarios.new.a11y.error-described',
        ],
      },
    },
    () =>
      forEachCase(
        [
          { type: 'image/svg+xml', size: 10 },
          { type: 'application/pdf', size: 10 },
          { type: 'image/png', size: 5 * 1024 * 1024 + 1 },
        ],
        async ({ type, size }) => {
          const user = await openForm();
          await chooseImage(user, createImage(type, size));
          expect(await screen.findByText(IMAGE_REJECTED)).toBeVisible();
          expect(imagePreview()).toBeNull();
          expect(
            screen.getByRole('button', { name: /画像を選ぶ/ }),
          ).toHaveAccessibleDescription(
            `ご自身で作成した画像か、掲載を許可された画像を使用してください。 ${IMAGE_REJECTED}`,
          );
        },
      ),
  );

  it('JPEG・PNG・WebP・GIF の5MBちょうどまでの画像は選べる', () =>
    forEachCase(
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
      async (type) => {
        const user = await openForm();
        await chooseImage(user, createImage(type, 5 * 1024 * 1024));
        await waitFor(() => expect(imagePreview()).toBeVisible());
        expect(screen.queryByText(IMAGE_REJECTED)).toBeNull();
      },
    ));
});

describe('アクセシビリティ', () => {
  it(
    '必須の3つの欄は、必須であることを支援技術に伝える',
    { meta: { criteria: ['scenarios.new.a11y.required-announced'] } },
    async () => {
      await openForm();
      for (const field of [textbox('シナリオ名'), system(), handout()])
        expect(field).toBeRequired();
      for (const field of [textbox('作者名'), textbox('シナリオ概要')])
        expect(field).not.toBeRequired();
    },
  );

  it(
    'すべての入力欄にアクセシブル名が付いている',
    { meta: { criteria: ['scenarios.new.a11y.labels'] } },
    async () => {
      await openForm();
      const form = within(screen.getByRole('form', { name: 'シナリオを登録' }));
      // 種類を問わず、支援技術に出る入力欄をすべて集める。
      const fields = (
        [
          'textbox',
          'searchbox',
          'combobox',
          'radiogroup',
          'radio',
          'spinbutton',
          'checkbox',
          'switch',
          'slider',
        ] as const
      ).flatMap((role) => form.queryAllByRole(role));
      expect(fields).toHaveLength(4 + 1 + 1 + 3 + 4);
      const upload = form.getByRole('button', { name: /画像を選ぶ/ });
      for (const field of [...fields, upload, ...form.getAllByRole('button')])
        expect(field).toHaveAccessibleName();
    },
  );
});
