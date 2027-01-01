import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createVideoAction, deleteVideoAction } from '../actions';
import {
  registrableSessionFixtures,
  videoFixture,
} from './ScenarioDetailPanel/fixtures';
import { VideoSection } from './VideoSection';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok, type Result } from '@/types/result';

import type { ComponentProps } from 'react';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { VideoLinkWithSession } from '../interface';

const { refresh, push, useAuth } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  useAuth: vi.fn(),
}));
vi.mock('../actions');
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh, push }),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 20_000 });

const VIEWER = {
  userId: 'viewer',
  userName: 'watashi',
  nickname: 'わたし',
  avatar: null,
};
const SCENARIO_ID = 'scenario';
const SAVE_ERROR = '動画を登録できませんでした';
const SAVE_UNKNOWN = '動画を登録できたか確認できませんでした';
const CHECK_LIST = '一覧を確かめる';
const DUPLICATED = 'この動画は既に登録されています';
const URL_INVALID = 'YouTube かニコニコ動画の、動画の URL を入力してください';
const VIEWER_FAILURES: SaveFailure[] = [
  { reason: 'unavailable', message: '利用者を確認できませんでした' },
  { reason: 'unregistered', message: 'プロフィールの登録をお願いします' },
];
const EXPIRED: SaveFailure = {
  reason: 'unauthenticated',
  message: 'ログインが必要です',
};

const other: VideoLinkWithSession = {
  ...videoFixture,
  title: '人の動画',
  spoiler: false,
};
const own: VideoLinkWithSession = {
  ...videoFixture,
  videoLinkId: 'v-own',
  title: '自分の動画',
  spoiler: false,
  createdById: VIEWER.userId,
  user: VIEWER,
};
const older: VideoLinkWithSession = {
  ...other,
  videoLinkId: 'v-old',
  title: '古い動画',
};

type Props = ComponentProps<typeof VideoSection>;
type SaveResult = Awaited<ReturnType<typeof createVideoAction>>;

const open = (props: Partial<Props> = {}) => {
  const ui = (next: Partial<Props>) => (
    <JotaiProvider>
      <SystemMessage />
      <AuthPromptProvider>
        <section id="videos">
          <VideoSection
            headingId="videos-heading"
            videos={[other]}
            currentUserId={VIEWER.userId}
            scenarioId={SCENARIO_ID}
            scenarioName="深海より還る声"
            registrableSessions={registrableSessionFixtures}
            {...props}
            {...next}
          />
        </section>
      </AuthPromptProvider>
    </JotaiProvider>
  );
  const view = render(ui({}));
  return {
    user: userEvent.setup(),
    unmount: view.unmount,
    /** 画面の全体に出る知らせだけを残して、別の画面へ移る。 */
    leave: () =>
      view.rerender(
        <JotaiProvider>
          <SystemMessage />
        </JotaiProvider>,
      ),
    /** revalidatePath で読み直した一覧を渡す。 */
    reload: (videos: VideoLinkWithSession[]) => view.rerender(ui({ videos })),
  };
};
type User = ReturnType<typeof open>['user'];

/** 応答を返すまで、保存を終わらせない。 */
const hold = <Args extends unknown[]>(
  action: (...args: Args) => Promise<SaveResult>,
) => {
  const response = Promise.withResolvers<SaveResult>();
  vi.mocked(action).mockReturnValueOnce(response.promise);
  return {
    succeed: () => act(async () => response.resolve(ok(undefined))),
    fail: (
      error: SaveResult extends Result<void, infer Failure> ? Failure : never,
    ) => act(async () => response.resolve(err(error))),
    disconnect: () => act(async () => response.reject(new Error('network'))),
  };
};

// ダイアログを開いている間は、後ろの画面が aria-hidden になる。
const section = () => {
  const element = document.getElementById('videos');
  if (isNil(element)) throw new Error('プレイ動画の節がありません');
  return within(element);
};
const rows = () => section().queryAllByRole('listitem', { hidden: true });
const titles = () =>
  rows().map(
    (row) =>
      within(row).getByRole('link', {
        name: /^(?!.*を開く（).*の登録、\d+件目）$/,
        hidden: true,
      }).textContent,
  );
const registerButton = () =>
  section().queryByRole('button', { name: '動画を登録', hidden: true });
const press = async (user: User, name: string) =>
  user.click(await screen.findByRole('button', { name }));
const form = () => screen.findByRole('dialog', { name: '動画を登録' });
const closed = (role: 'dialog' | 'alertdialog' = 'dialog') =>
  waitFor(() => expect(screen.queryByRole(role)).toBeNull());
const urlField = () =>
  screen.getByRole('textbox', { name: /YouTube かニコニコ動画の URL/ });
const titleField = () => screen.getByRole('textbox', { name: /タイトル/ });
const sessionField = () => screen.getByRole('combobox', { name: 'セッション' });
const spoilerField = () => screen.getByRole('switch', { name: 'ネタバレあり' });

const [latest, undated] = registrableSessionFixtures;
if (isNil(latest) || isNil(undated)) throw new Error('fixture がありません');
const WRITTEN = {
  videoUrl: 'https://youtu.be/8fKq2LmZx4A?t=10',
  title: '振り返り雑談',
  sessionId: latest.gameSessionId,
  spoiler: true,
};

const fill = async (user: User, { videoUrl, title } = WRITTEN) => {
  await press(user, '動画を登録');
  await form();
  await user.click(urlField());
  await user.paste(videoUrl);
  await user.click(titleField());
  await user.paste(title);
  await user.click(spoilerField());
};
const expectFilled = async () => {
  await form();
  expect(urlField()).toHaveValue(WRITTEN.videoUrl);
  expect(titleField()).toHaveValue(WRITTEN.title);
  expect(sessionField()).toHaveTextContent('深海卓 第2回');
  expect(spoilerField()).toBeChecked();
};

beforeEach(() => {
  // __mocks__ の関数は Storybook のもので、vi.clearAllMocks では消えない。
  vi.mocked(createVideoAction).mockReset();
  vi.mocked(deleteVideoAction).mockReset();
  refresh.mockReset();
  push.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  useAuth.mockReturnValue({ user: VIEWER });
});

describe('プレイ動画の登録', () => {
  it(
    '登録できるセッションがあるときだけ「動画を登録」を出す',
    { meta: { criteria: ['scenarios.video.access.register-entry'] } },
    () => {
      const { unmount } = open();
      expect(registerButton()).toBeVisible();
      unmount();
      open({ registrableSessions: [] });
      expect(registerButton()).toBeNull();
    },
  );

  it(
    'フォームに4つの入力があり、セッションはいちばん新しいものが選ばれている',
    {
      meta: {
        criteria: [
          'scenarios.video.register.form',
          'scenarios.video.register.session-choices',
        ],
      },
    },
    async () => {
      const { user } = open();
      await press(user, '動画を登録');
      expect(await form()).toHaveAccessibleDescription('深海より還る声');
      expect(urlField()).toHaveValue('');
      expect(titleField()).toHaveValue('');
      expect(spoilerField()).not.toBeChecked();
      expect(sessionField()).toHaveTextContent('深海卓 第2回11月16日（月）');

      await user.click(sessionField());
      const options = await screen.findAllByRole('option');
      expect(options.map(({ textContent }) => textContent)).toEqual([
        '深海卓 第2回11月16日（月）',
        '深海卓 第1回',
      ]);
    },
  );

  it(
    '応答を待たずにフォームを閉じて一覧の先頭に出し、送信中は続けて操作できない',
    {
      meta: {
        criteria: [
          'scenarios.video.register.shows',
          'scenarios.video.submit.no-double-submit#register',
        ],
        commonEvidence: ['video-submit-pending'],
      },
    },
    async () => {
      const { user, reload } = open({ videos: [own, other] });
      const response = hold(createVideoAction);
      await fill(user);
      await user.dblClick(screen.getByRole('button', { name: '登録する' }));

      await closed();
      expect(titles()).toEqual(['振り返り雑談', '自分の動画', '人の動画']);
      expect(rows()[0]).toHaveTextContent('YouTube・登録: わたし');
      expect(
        screen.getByRole('button', {
          name: 'ネタバレ表示（わたしの登録、1件目）',
        }),
      ).toBeVisible();
      await waitFor(() => expect(registerButton()).toHaveFocus());

      expect(registerButton()).toHaveAttribute('aria-disabled', 'true');
      await press(user, '動画を登録');
      await press(user, '自分の動画を削除');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(createVideoAction).toHaveBeenCalledExactlyOnceWith(
        {
          scenarioId: SCENARIO_ID,
          videoLinkId: expect.stringMatching(/^[0-9A-Z]{26}$/),
        },
        WRITTEN,
      );

      reload([{ ...own, videoLinkId: 'v-new', title: '振り返り雑談' }, own]);
      await response.succeed();
      await waitFor(() =>
        expect(titles()).toEqual(['振り返り雑談', '自分の動画']),
      );
      expect(registerButton()).toHaveAttribute('aria-disabled', 'false');

      // 続けて登録するときは、前の内容を残さない
      await press(user, '動画を登録');
      await form();
      expect(urlField()).toHaveValue('');
    },
  );

  it('選び直したセッションで登録する', async () => {
    const { user } = open();
    const response = hold(createVideoAction);
    await fill(user);
    await user.click(sessionField());
    await user.click(
      await screen.findByRole('option', { name: '深海卓 第1回' }),
    );
    await press(user, '登録する');
    expect(createVideoAction).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      { ...WRITTEN, sessionId: undated.gameSessionId },
    );
    await response.succeed();
  });

  it(
    '空の入力と101文字以上のタイトルは送らず、該当する欄に理由を結び付ける',
    {
      meta: {
        criteria: [
          'scenarios.video.validation.title-message',
          'scenarios.video.validation.url-message',
          'scenarios.video.a11y.form-errors',
        ],
      },
    },
    async () => {
      const { user } = open();
      await press(user, '動画を登録');
      await form();
      await press(user, '登録する');
      await waitFor(() => expect(urlField()).toBeInvalid());
      expect(urlField()).toHaveAccessibleDescription(URL_INVALID);
      expect(titleField()).toBeInvalid();
      expect(titleField()).toHaveAccessibleDescription(
        '0 / 100 タイトルを入力してください',
      );

      await user.click(urlField());
      await user.paste('https://www.twitch.tv/videos/2049381');
      await user.click(titleField());
      await user.paste('あ'.repeat(101));
      await press(user, '登録する');
      await waitFor(() =>
        expect(titleField()).toHaveAccessibleDescription(
          '101 / 100 タイトルは100文字以内で入力してください',
        ),
      );
      expect(urlField()).toHaveAccessibleDescription(URL_INVALID);
      expect(createVideoAction).not.toHaveBeenCalled();
    },
  );

  it(
    '登録済みの動画は、一覧を戻し、入力を保ったフォームの URL の欄に理由を出す',
    {
      meta: {
        criteria: [
          'scenarios.video.register.duplicate-message',
          'scenarios.video.a11y.form-errors',
        ],
      },
    },
    async () => {
      const { user } = open();
      const response = hold(createVideoAction);
      await fill(user);
      await press(user, '登録する');
      await closed();
      await response.fail({ message: DUPLICATED, field: 'videoUrl' });

      await expectFilled();
      await waitFor(() => expect(urlField()).toBeInvalid());
      expect(urlField()).toHaveAccessibleDescription(DUPLICATED);
      expect(titleField()).toBeValid();
      await waitFor(() => expect(titles()).toEqual(['人の動画']));

      // 直した URL は、前の理由に止められずに送れる
      const retried = hold(createVideoAction);
      await user.clear(urlField());
      await user.click(urlField());
      await user.paste('https://www.nicovideo.jp/watch/sm9');
      await press(user, '登録する');
      await waitFor(() => expect(createVideoAction).toHaveBeenCalledTimes(2));
      await retried.succeed();
    },
  );

  it(
    '登録に失敗したか、応答を受け取れないと、一覧を戻し、入力を保ったフォームで知らせて、もう一度送れる',
    {
      meta: {
        criteria: [
          'scenarios.video.error.register-failed-plain',
          'scenarios.video.error.register-unconfirmed',
          'scenarios.video.a11y.form-errors',
        ],
        commonEvidence: ['video-submit-failed'],
      },
    },
    async () => {
      const { user } = open();
      await fill(user);
      for (const [message, answer] of [
        [SAVE_ERROR, { message: SAVE_ERROR }],
        [SAVE_UNKNOWN, null],
      ] as const) {
        const response = hold(createVideoAction);
        await press(user, '登録する');
        await waitFor(() =>
          expect(titles()).toEqual(['振り返り雑談', '人の動画']),
        );
        await (isNil(answer) ? response.disconnect() : response.fail(answer));
        await expectFilled();
        const alert = await within(await form()).findByRole('alert');
        expect(within(alert).getByText(message)).toBeVisible();
        expect(alert).not.toHaveTextContent('network');
        expect(
          within(alert).queryAllByRole('button', { name: CHECK_LIST }),
        ).toHaveLength(isNil(answer) ? 1 : 0);
        await waitFor(() => expect(titles()).toEqual(['人の動画']));
      }
      const retried = hold(createVideoAction);
      await press(user, '登録する');
      await closed();
      expect(createVideoAction).toHaveBeenCalledTimes(3);
      await retried.succeed();
    },
  );

  it(
    '登録できたか分からないとき「一覧を確かめる」で読み直し、一覧に無ければ入力を残し、あれば残さない',
    {
      meta: {
        criteria: ['scenarios.video.error.register-check-list'],
        commonEvidence: ['video-check-list'],
      },
    },
    async () => {
      const { user, reload } = open();
      const response = hold(createVideoAction);
      await fill(user);
      await press(user, '登録する');
      await response.disconnect();
      await expectFilled();
      await press(user, CHECK_LIST);
      await closed();
      expect(refresh).toHaveBeenCalledOnce();
      await waitFor(() => expect(registerButton()).toHaveFocus());

      // 一覧に無ければ、キャンセルしても開き直すたびに入力が残っている
      for (let count = 0; count < 2; count++) {
        await press(user, '動画を登録');
        await expectFilled();
        expect(within(await form()).queryByRole('alert')).toBeNull();
        await press(user, 'キャンセル');
        await closed();
      }

      reload([
        { ...own, videoUrl: 'https://www.youtube.com/watch?v=8fKq2LmZx4A' },
        other,
      ]);
      // 登録できていたと分かったら、あとで一覧から消えても入力は戻らない
      reload([other]);
      await press(user, '動画を登録');
      await form();
      expect(urlField()).toHaveValue('');
      expect(titleField()).toHaveValue('');
    },
  );

  it(
    'タイトルの欄に、入力した文字数と上限を出す',
    { meta: { criteria: ['scenarios.video.register.title-count'] } },
    async () => {
      const { user } = open();
      await press(user, '動画を登録');
      const dialog = within(await form());
      expect(dialog.getByText('0 / 100')).toBeVisible();
      await user.click(titleField());
      await user.paste('深海卓 感想戦');
      expect(dialog.getByText('7 / 100')).toBeVisible();
      expect(titleField()).toHaveAccessibleDescription('7 / 100');
    },
  );

  it(
    '利用者を確認できない障害と未登録では、ログインの案内ではなく、その理由をフォームに出す',
    { meta: { commonEvidence: ['video-submit-viewer'] } },
    async () => {
      const { user } = open();
      await fill(user);
      for (const failure of VIEWER_FAILURES) {
        const response = hold(createVideoAction);
        await press(user, '登録する');
        await response.fail(failure);
        await expectFilled();
        expect(
          await within(await form()).findByRole('alert'),
        ).toHaveTextContent(failure.message);
        expect(screen.queryByText(/ログインが切れた/)).toBeNull();
      }
    },
  );

  it(
    'フォームはフォーカスを中に留め、Escape で閉じると「動画を登録」に戻る',
    { meta: { criteria: ['scenarios.video.a11y.dialog'] } },
    async () => {
      const { user } = open();
      const response = hold(createVideoAction);
      await press(user, '動画を登録');
      const dialog = await form();
      await waitFor(() =>
        expect(dialog.contains(document.activeElement)).toBe(true),
      );
      for (let count = 0; count < 9; count++) {
        await user.tab();
        expect(dialog.contains(document.activeElement)).toBe(true);
      }
      await user.keyboard('{Escape}');
      await closed();
      await waitFor(() => expect(registerButton()).toHaveFocus());

      // 失敗して開き直したフォームでも同じ
      await fill(user);
      await press(user, '登録する');
      await closed();
      await response.fail({ message: SAVE_ERROR });
      await expectFilled();
      await user.keyboard('{Escape}');
      await closed();
      await waitFor(() => expect(registerButton()).toHaveFocus());
    },
  );

  it(
    'ログインが切れていたら、入力を残してログインの案内を開き、ログインし直して開くと入力が戻る',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#video-register',
          'common.login-expired.restore#video-register',
          'common.login-expired.focus#video-register',
          'common.login-expired.discard#video-register',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      const { user, unmount } = open();
      const response = hold(createVideoAction);
      await fill(user);
      await press(user, '登録する');
      await response.fail(EXPIRED);
      expect(
        await screen.findByText(
          /ログインが切れたため、動画を登録できませんでした。入力した内容は残っています。/,
        ),
      ).toBeVisible();
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      expect(titles()).toEqual(['人の動画']);
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '登録する' })).toHaveFocus(),
      );
      await expectFilled();
      unmount();

      // 一覧を読み込めない間はフォームを出せないので、残した入力を使い切らない
      const { unmount: unmountFailed } = open({ videos: null });
      expect(
        screen.queryByText('ログインの前に入力していた内容を戻しました'),
      ).toBeNull();
      unmountFailed();

      const { unmount: unmountRestored } = open();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      await expectFilled();

      // もう一度切れても、同じ画面のままログインし直して登録できれば、残した入力は消える
      const expiredAgain = hold(createVideoAction);
      await press(user, '登録する');
      await expiredAgain.fail(EXPIRED);
      await press(user, 'あとで');
      expect(window.localStorage.length).toBeGreaterThan(0);
      await expectFilled();
      const retry = hold(createVideoAction);
      await press(user, '登録する');
      await retry.succeed();
      expect(window.localStorage).toHaveLength(0);
      unmountRestored();
      open();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );
});

describe('自分のプレイ動画の削除', () => {
  const confirmDelete = async (user: User) => {
    await press(user, '自分の動画を削除');
    return within(
      await screen.findByRole('alertdialog', {
        name: 'プレイ動画を削除しますか？',
      }),
    );
  };

  it(
    '「削除」は自分が登録した動画だけにあり、タイトルで区別できる',
    {
      meta: {
        criteria: [
          'scenarios.video.access.delete-entry',
          'scenarios.video.a11y.delete-button-name',
        ],
      },
    },
    () => {
      open({ videos: [other, own] });
      const buttons = section().getAllByRole('button', { name: /削除$/ });
      expect(buttons).toHaveLength(1);
      expect(buttons[0]).toHaveAccessibleName('自分の動画を削除');
      expect(rows()[1]).toContainElement(buttons[0] ?? null);
    },
  );

  it(
    '確定するまで削除せず、キャンセルするとボタンにフォーカスが戻る',
    {
      meta: {
        criteria: [
          'scenarios.video.delete.confirm',
          'scenarios.video.a11y.dialog',
        ],
      },
    },
    async () => {
      const { user } = open({ videos: [own] });
      const dialog = await confirmDelete(user);
      expect(dialog.getByText('自分の動画')).toBeVisible();
      expect(dialog.getByText('YouTube の動画は残ります。')).toBeVisible();
      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
      await closed('alertdialog');
      expect(deleteVideoAction).not.toHaveBeenCalled();
      expect(titles()).toEqual(['自分の動画']);
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: '自分の動画を削除' }),
        ).toHaveFocus(),
      );
      await confirmDelete(user);
      await user.keyboard('{Escape}');
      await closed('alertdialog');
      expect(titles()).toEqual(['自分の動画']);
    },
  );

  it(
    '確定すると、応答を待たずに一覧から消え、次の行へ、無ければ見出しへフォーカスが移る',
    {
      meta: {
        criteria: [
          'scenarios.video.delete.removes',
          'scenarios.video.submit.no-double-submit#delete',
          'scenarios.video.a11y.focus-after-delete',
        ],
        commonEvidence: ['video-delete-pending'],
      },
    },
    async () => {
      for (const { videos, rest } of [
        { videos: [other, own, older], rest: [other, older] },
        { videos: [other, own], rest: [other] },
      ]) {
        vi.mocked(deleteVideoAction).mockReset();
        const { user, reload, unmount } = open({ videos });
        const response = hold(deleteVideoAction);
        const dialog = await confirmDelete(user);
        await user.dblClick(
          dialog.getByRole('button', { name: '一覧から削除' }),
        );
        await closed('alertdialog');
        const remaining = rest.map(({ title }) => title);
        expect(titles()).toEqual(remaining);
        await waitFor(() =>
          expect(
            rows()[1] ?? screen.getByRole('heading', { name: 'プレイ動画' }),
          ).toHaveFocus(),
        );
        reload(rest);
        await response.succeed();
        expect(deleteVideoAction).toHaveBeenCalledExactlyOnceWith({
          scenarioId: SCENARIO_ID,
          videoLinkId: 'v-own',
        });
        expect(titles()).toEqual(remaining);
        unmount();
      }
    },
  );

  it(
    '削除に失敗したか、応答を受け取れないと、元の位置に戻し、画面の上部で知らせる',
    {
      meta: {
        criteria: [
          'scenarios.video.error.delete-failed',
          'scenarios.video.error.delete-unconfirmed',
        ],
        commonEvidence: ['video-delete-failed'],
      },
    },
    async () => {
      const { user } = open({ videos: [other, own, older] });
      for (const [message, answer] of [
        [
          '動画を削除できませんでした',
          { message: '動画を削除できませんでした' },
        ],
        ['動画を削除できたか確認できませんでした', null],
      ] as const) {
        const response = hold(deleteVideoAction);
        const dialog = await confirmDelete(user);
        await user.click(dialog.getByRole('button', { name: '一覧から削除' }));
        await waitFor(() => expect(titles()).toEqual(['人の動画', '古い動画']));
        await (isNil(answer) ? response.disconnect() : response.fail(answer));
        const notice = await screen.findByText(message);
        expect(notice).toBeVisible();
        expect(
          screen.queryAllByRole('button', { name: CHECK_LIST }),
        ).toHaveLength(isNil(answer) ? 1 : 0);
        expect(notice.closest('[aria-live="polite"]')).not.toBeNull();
        await waitFor(() =>
          expect(titles()).toEqual(['人の動画', '自分の動画', '古い動画']),
        );
      }
    },
  );

  it(
    '削除できたか分からないとき「一覧を確かめる」で読み直し、知らせを消して見出しへフォーカスを移す',
    { meta: { criteria: ['scenarios.video.error.delete-check-list'] } },
    async () => {
      const { user } = open({ videos: [own] });
      const response = hold(deleteVideoAction);
      const dialog = await confirmDelete(user);
      await user.click(dialog.getByRole('button', { name: '一覧から削除' }));
      await response.disconnect();
      await press(user, CHECK_LIST);
      expect(refresh).toHaveBeenCalledOnce();
      expect(
        screen.queryByText('動画を削除できたか確認できませんでした'),
      ).toBeNull();
      expect(screen.getByRole('heading', { name: 'プレイ動画' })).toHaveFocus();
    },
  );

  it('別の画面へ移ったあとに「一覧を確かめる」を押すと、知らせを消して一覧のある画面へ戻る', async () => {
    const { user, leave } = open({ videos: [own] });
    const response = hold(deleteVideoAction);
    const dialog = await confirmDelete(user);
    await user.click(dialog.getByRole('button', { name: '一覧から削除' }));
    await response.disconnect();
    await screen.findByRole('button', { name: CHECK_LIST });
    leave();
    await press(user, CHECK_LIST);
    expect(push).toHaveBeenCalledWith(`/scenarios/${SCENARIO_ID}`);
    expect(refresh).not.toHaveBeenCalled();
    expect(
      screen.queryByText('動画を削除できたか確認できませんでした'),
    ).toBeNull();
  });

  it(
    '利用者を確認できない障害と未登録では、理由を続けて知らせる',
    { meta: { commonEvidence: ['video-delete-viewer'] } },
    async () => {
      const { user } = open({ videos: [own] });
      for (const failure of VIEWER_FAILURES) {
        const response = hold(deleteVideoAction);
        const dialog = await confirmDelete(user);
        await user.click(dialog.getByRole('button', { name: '一覧から削除' }));
        await response.fail(failure);
        expect(
          await screen.findByText(
            `動画を削除できませんでした。${failure.message}`,
          ),
        ).toBeVisible();
        expect(screen.queryByText(/ログインが切れた/)).toBeNull();
        await waitFor(() => expect(titles()).toEqual(['自分の動画']));
      }
    },
  );

  it(
    'ログインが切れていたら、動画を戻してログインの案内を開く',
    {
      meta: { criteria: ['common.login-expired.action-prompt#video-delete'] },
    },
    async () => {
      const { user } = open({ videos: [own] });
      const response = hold(deleteVideoAction);
      const dialog = await confirmDelete(user);
      await user.click(dialog.getByRole('button', { name: '一覧から削除' }));
      await response.fail(EXPIRED);
      expect(
        await screen.findByText(
          /ログインが切れたため、動画を削除できませんでした。ログインしてから/,
        ),
      ).toBeVisible();
      await waitFor(() => expect(titles()).toEqual(['自分の動画']));
    },
  );
});
