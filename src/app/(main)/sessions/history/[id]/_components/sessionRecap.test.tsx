import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  completedSession,
  mockCreator,
  mockKeeper,
} from '../../../[id]/__mocks__/detailMocks';
import { getSessionDetail } from '../../../[id]/adapter';
import { endedSessionViews } from '../__mocks__/endedSessionView';
import { updateSessionRecapAction } from '../actions';
import { getSessionRecap } from '../adapter';
import { loadEndedSessionView } from '../viewModel';
import { EndedSessionDetailContent } from './EndedSessionDetailContent';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { holdResponse } from '@/__tests__/helpers/sessionDetail';
import {
  getOwnReview,
  getScenarioReviewStats,
  getUserScenarioPreference,
} from '@/app/(main)/scenarios/[id]/adapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getPageViewerId } from '@/lib/pageViewerId';
import { err, ok } from '@/types/result';

import type { EndedSessionView } from '../interface';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('../actions', () => ({ updateSessionRecapAction: vi.fn() }));
vi.mock('../adapter', () => ({ getSessionRecap: vi.fn() }));
vi.mock('../../../[id]/adapter', () => ({ getSessionDetail: vi.fn() }));
vi.mock('@/app/(main)/scenarios/[id]/actions');
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getOwnReview: vi.fn(),
  getScenarioReviewStats: vi.fn(),
  getUserScenarioPreference: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/sessions/history',
  useSearchParams: () => new URLSearchParams(),
}));

const SAVED = { result: '全員生還', body: '楽しかったです。\n次は続編で。' };
const WRITTEN = { result: '1人ロスト', body: '灯台守は終点に残りました。' };
const EMPTY = { result: '', body: '' };
const RESTORED = 'ログインの前に入力していた内容を戻しました';

const { completed, cancelled, noScenario } = endedSessionViews;
const byManager = (recap: typeof SAVED): EndedSessionView => ({
  ...completed,
  recap: { ...recap, canEdit: true },
});
const byParticipant = (recap: typeof SAVED): EndedSessionView => ({
  ...completed,
  recap: { ...recap, canEdit: false },
});

const open = (view: EndedSessionView) => {
  render(
    <JotaiProvider>
      <SystemMessage />
      <AuthPromptProvider>
        <EndedSessionDetailContent view={view} />
      </AuthPromptProvider>
    </JotaiProvider>,
    {
      wrapper: createQueryTestWrapper({ queryClient: createTestQueryClient() }),
    },
  );
  return userEvent.setup();
};
type User = ReturnType<typeof open>;

const memberOf = (status: 'CONFIRMED' | 'PENDING') => {
  const member = completedSession.participants.find(
    ({ participantStatus, participantType }) =>
      participantStatus === status && participantType === 'PLAYER',
  );
  if (isNil(member)) throw new Error(`${status} の PL が要ります`);
  return member;
};
const confirmed = memberOf('CONFIRMED');
const applicant = memberOf('PENDING');
const spectator = {
  ...confirmed,
  userId: 'spectator',
  participantType: 'SPECTATOR' as const,
};

/** 閲覧者を変えて詳細を読み込み、画面を開く */
const openAs = async (viewerId: string | null) => {
  vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
  const loaded = await loadEndedSessionView(completedSession.gameSessionId);
  if (!loaded.success || loaded.data.kind !== 'view')
    throw new Error('詳細を組み立てられませんでした');
  return open(loaded.data.view);
};

const querySection = () => screen.queryByRole('region', { name: '振り返り' });
const section = () => within(screen.getByRole('region', { name: '振り返り' }));
const button = (name: string) => section().getByRole('button', { name });
const field = (name: string) => section().getByRole('textbox', { name });
const bodyText = (text: string) =>
  section().getByText((_, element) => element?.textContent === text, {
    selector: 'p',
  });
const expectShown = ({ result, body }: typeof SAVED) => {
  expect(section().getByText(result)).toBeVisible();
  expect(bodyText(body)).toBeVisible();
  expect(section().queryByRole('textbox')).toBeNull();
};
const fill = async (user: User) => {
  await user.click(button('振り返りを編集'));
  for (const [name, text] of [
    ['結果', WRITTEN.result],
    ['振り返り', WRITTEN.body],
  ] as const) {
    await user.clear(field(name));
    await user.type(field(name), text);
  }
};
const write = async (user: User) => {
  await fill(user);
  await user.click(button('保存する'));
};
const expectWritten = async () => {
  await waitFor(() => expect(field('結果')).toHaveValue(WRITTEN.result));
  expect(field('振り返り')).toHaveValue(WRITTEN.body);
};

beforeEach(() => {
  mockVisibleClientRects();
  localStorage.clear();
  useAuth.mockReturnValue({
    user: { userId: completed.currentUserId },
    isAuthenticated: true,
    isNewUser: false,
  });
  vi.mocked(getSessionDetail).mockResolvedValue(
    ok({
      ...completedSession,
      participants: [...completedSession.participants, spectator],
    }),
  );
  vi.mocked(getScenarioReviewStats).mockResolvedValue(
    ok({ reviewCount: 0, avgRating: null }),
  );
  vi.mocked(getOwnReview).mockResolvedValue(ok(null));
  vi.mocked(getUserScenarioPreference).mockResolvedValue(ok(null));
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('振り返りを読む', () => {
  it(
    '結果と振り返りは、主催者と確定した PL・観戦者に出し、それ以外の人には節ごと出さない',
    { meta: { criteria: ['sessions.recap.access.viewers'] } },
    async () => {
      vi.mocked(getSessionRecap).mockResolvedValue(ok(SAVED));
      for (const [viewerId, isShown] of [
        [mockCreator.userId, true],
        [mockKeeper.userId, true],
        [confirmed.userId, true],
        [spectator.userId, true],
        [applicant.userId, false],
        ['stranger', false],
        [null, false],
      ] as const) {
        vi.mocked(getSessionRecap).mockClear();
        await openAs(viewerId);
        if (isShown) {
          expectShown(SAVED);
          // 直せるのは主催者（作成者と GM）だけ
          expect(section().queryAllByRole('button')).toHaveLength(
            viewerId === mockCreator.userId || viewerId === mockKeeper.userId
              ? 1
              : 0,
          );
        } else {
          expect(querySection()).toBeNull();
          expect(screen.queryByText(SAVED.result)).toBeNull();
          expect(getSessionRecap).not.toHaveBeenCalled();
        }
        cleanup();
      }
    },
  );

  it(
    '主催者でない参加者には、書く・編集の操作を出さない',
    { meta: { criteria: ['sessions.recap.access.edit-hidden'] } },
    () => {
      open(byParticipant(SAVED));
      expectShown(SAVED);
      expect(section().queryByRole('button')).toBeNull();
    },
  );

  it(
    '結果があれば節の先頭に出し、無ければ本文だけを出す',
    { meta: { criteria: ['sessions.recap.view.result'] } },
    () => {
      open(byParticipant(SAVED));
      const label = section().getByText('結果');
      expect(label).toBeVisible();
      expect(
        label.compareDocumentPosition(bodyText(SAVED.body)) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      cleanup();

      open(byParticipant({ ...SAVED, result: '' }));
      expect(bodyText(SAVED.body)).toBeVisible();
      expect(section().queryByText('結果')).toBeNull();
    },
  );

  it(
    '振り返りの本文は、改行を保って出す',
    { meta: { criteria: ['sessions.recap.view.body'] } },
    () => {
      open(byParticipant(SAVED));
      // 改行の文字を残し、そのまま表示するスタイルを当てる
      expect(bodyText(SAVED.body).textContent).toBe(SAVED.body);
      expect(bodyText(SAVED.body)).toHaveClass('white-space_pre-wrap');
    },
  );

  it(
    '何も書かれていないとき、主催者でない参加者には節を出さない',
    { meta: { criteria: ['sessions.recap.view.empty-participant'] } },
    async () => {
      vi.mocked(getSessionRecap).mockResolvedValue(ok(EMPTY));
      await openAs(confirmed.userId);
      expect(getSessionRecap).toHaveBeenCalledOnce();
      expect(querySection()).toBeNull();
      expect(
        screen.getByRole('region', { name: 'いっしょに遊んだ人' }),
      ).toBeVisible();
    },
  );

  it(
    '何も書かれていないとき、主催者には書き始めるボタンを出す',
    { meta: { criteria: ['sessions.recap.view.empty-manager'] } },
    async () => {
      const user = open(byManager(EMPTY));
      expect(section().getByText('まだありません')).toBeVisible();
      await user.click(button('振り返りを書く'));
      expect(field('結果')).toHaveValue('');
      expect(field('結果')).toHaveFocus();
      expect(field('振り返り')).toHaveValue('');
    },
  );

  it(
    '目次は、振り返りかレビューの節があるときだけ出し、表示している節だけへ移動する',
    { meta: { criteria: ['sessions.history.detail.toc-sections'] } },
    () => {
      const recap = { ...SAVED, canEdit: false };
      const COMPANIONS = 'いっしょに遊んだ人';
      const REVIEW = 'シナリオのレビュー';
      for (const { view, names } of [
        {
          view: { ...completed, recap },
          names: ['振り返り', COMPANIONS, REVIEW],
        },
        { view: { ...completed, recap: null }, names: [COMPANIONS, REVIEW] },
        { view: { ...noScenario, recap }, names: ['振り返り', COMPANIONS] },
        { view: { ...cancelled, recap: null }, names: [] },
      ]) {
        open(view);
        const toc = screen.queryByRole('navigation', { name: '目次' });
        const links = isNil(toc) ? [] : within(toc).getAllByRole('link');
        expect(links.map(({ textContent }) => textContent)).toEqual(names);
        for (const link of links)
          expect(document.querySelector(link.getAttribute('href') ?? '')).toBe(
            screen.getByRole('region', { name: link.textContent }),
          );
        cleanup();
      }
    },
  );
});

describe('振り返りを直す', () => {
  it(
    '直して保存すると、応答を待たずに結果と本文が変わる',
    {
      meta: {
        criteria: ['sessions.recap.edit.save'],
        commonEvidence: ['session-recap-submit-pending'],
      },
    },
    async () => {
      const user = open(byManager(SAVED));
      const save = holdResponse(updateSessionRecapAction);
      await write(user);

      await waitFor(() => expectShown(WRITTEN));
      // 応答を待つ間は、もう一度送る操作も編集する操作も出さない
      expect(section().queryByRole('button')).toBeNull();
      expect(updateSessionRecapAction).toHaveBeenCalledExactlyOnceWith(
        completed.gameSessionId,
        WRITTEN,
      );
      await save.respond(ok(undefined));
      await waitFor(() => expect(button('振り返りを編集')).toHaveFocus());
    },
  );

  it(
    '結果の欄で Enter を押すと、送信せずに振り返りの欄へ移る',
    { meta: { criteria: ['sessions.recap.input.result-enter'] } },
    async () => {
      const user = open(byManager(SAVED));
      await user.click(button('振り返りを編集'));
      // 変換を確定する Enter では移らない
      fireEvent.keyDown(field('結果'), { key: 'Enter', isComposing: true });
      expect(field('結果')).toHaveFocus();
      await user.type(field('結果'), '{Enter}');
      expect(field('振り返り')).toHaveFocus();
      expect(updateSessionRecapAction).not.toHaveBeenCalled();
    },
  );

  it('上限を超えると保存せず、欄の下で知らせる', async () => {
    const user = open(byManager(SAVED));
    await user.click(button('振り返りを編集'));
    for (const [name, limit] of [
      ['結果', 30],
      ['振り返り', 2000],
    ] as const)
      fireEvent.change(field(name), {
        target: { value: 'あ'.repeat(limit + 1) },
      });
    await user.click(button('保存する'));
    for (const [name, message] of [
      ['結果', '結果は30文字以内で入力してください'],
      ['振り返り', '振り返りは2000文字以内で入力してください'],
    ] as const) {
      await waitFor(() => expect(field(name)).toBeInvalid());
      expect(field(name)).toHaveAccessibleDescription(
        expect.stringContaining(message),
      );
    }
    expect(updateSessionRecapAction).not.toHaveBeenCalled();
  });

  it('保存を待つ間に別の場所へ移っていたら、フォーカスを戻さない', async () => {
    const user = open(byManager(SAVED));
    const save = holdResponse(updateSessionRecapAction);
    await write(user);
    const [link] = screen.getAllByRole('link');
    link?.focus();
    expect(link).toHaveFocus();
    await save.respond(ok(undefined));
    await waitFor(() => expect(button('振り返りを編集')).toBeVisible());
    expect(link).toHaveFocus();
  });

  it(
    '「キャンセル」を押すと、保存せずに元の表示に戻り、次に開くと元の内容から始まる',
    { meta: { criteria: ['sessions.recap.edit.cancel'] } },
    async () => {
      const user = open(byManager(SAVED));
      await user.click(button('振り返りを編集'));
      await user.type(field('結果'), 'の予定');
      await user.click(button('キャンセル'));

      expectShown(SAVED);
      expect(button('振り返りを編集')).toHaveFocus();
      expect(updateSessionRecapAction).not.toHaveBeenCalled();
      await user.click(button('振り返りを編集'));
      expect(field('結果')).toHaveValue(SAVED.result);
    },
  );

  it(
    '保存に失敗すると表示を元に戻し、書いた内容を保った入力欄に知らせる',
    {
      meta: {
        criteria: ['sessions.recap.error.save'],
        commonEvidence: ['session-recap-submit-failed'],
      },
    },
    async () => {
      const user = open(byManager(SAVED));
      const save = holdResponse(updateSessionRecapAction);
      await write(user);
      await waitFor(() => expectShown(WRITTEN));
      await save.respond(err({ message: '振り返りを保存できませんでした' }));

      expect(await section().findByRole('alert')).toHaveTextContent(
        /^振り返りを保存できませんでした$/,
      );
      await expectWritten();
      await waitFor(() => expect(button('保存する')).toHaveFocus());
      await user.click(button('キャンセル'));
      expectShown(SAVED);
    },
  );

  it(
    '送り直しても応答を受け取れないと、確認できなかったことを伝え、もう一度送れる',
    {
      meta: {
        criteria: ['sessions.recap.error.no-answer'],
        commonEvidence: ['session-recap-submit-unknown'],
      },
    },
    async () => {
      const user = open(byManager(SAVED));
      const save = vi.mocked(updateSessionRecapAction);
      save.mockRejectedValue(new TypeError('Failed to fetch'));
      await write(user);

      expect(await section().findByRole('alert')).toHaveTextContent(
        /^サーバーに接続できず、振り返りを保存できたか確認できませんでした$/,
      );
      await expectWritten();
      save.mockReset();
      save.mockResolvedValue(ok(undefined));
      await user.click(button('保存する'));
      await waitFor(() => expect(section().queryByRole('textbox')).toBeNull());
      expect(save).toHaveBeenCalledExactlyOnceWith(
        completed.gameSessionId,
        WRITTEN,
      );
    },
  );

  it(
    '利用者を確認できない障害と未登録では、ログインの案内ではなく、その理由を入力欄で知らせる',
    { meta: { commonEvidence: ['session-recap-submit-viewer'] } },
    async () => {
      const user = open(byManager(SAVED));
      await fill(user);
      for (const failure of [
        { reason: 'unavailable', message: '確認の障害' },
        { reason: 'unregistered', message: '登録の案内' },
      ] as const) {
        const save = holdResponse(updateSessionRecapAction);
        await user.click(
          await section().findByRole('button', { name: '保存する' }),
        );
        await save.respond(err(failure));
        expect(await section().findByRole('alert')).toHaveTextContent(
          failure.message,
        );
        await expectWritten();
        expect(screen.queryByText(/ログインが切れた/)).toBeNull();
      }
    },
  );

  it(
    'ログインが切れていたら案内を開いて入力を残し、ログインし直すと戻る',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#session-recap',
          'common.login-expired.restore#session-recap',
          'common.login-expired.focus#session-recap',
          'common.login-expired.discard#session-recap',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      const save = vi.mocked(updateSessionRecapAction);
      save.mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      const user = open(byManager(SAVED));
      await write(user);
      expect(
        await screen.findByText(
          'ログインが切れたため、振り返りを保存できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
        ),
      ).toBeVisible();
      await closeLoginPrompt(user);
      await expectWritten();
      await waitFor(() => expect(button('保存する')).toHaveFocus());
      expect(screen.queryByText('ログインが必要です')).toBeNull();
      cleanup();

      const reopened = open(byManager(SAVED));
      expect(await screen.findByText(RESTORED)).toBeInTheDocument();
      await expectWritten();
      save.mockResolvedValueOnce(ok(undefined));
      await reopened.click(button('保存する'));
      await waitFor(() => expect(localStorage).toHaveLength(0));
    },
  );
});
