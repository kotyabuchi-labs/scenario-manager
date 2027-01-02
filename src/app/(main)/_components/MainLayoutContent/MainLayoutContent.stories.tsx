import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { isNil } from 'ramda';
import { expect, fn, mocked, userEvent, within } from 'storybook/test';

import { MoveTracker } from '../../../../../.storybook/components/MoveTracker';
import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { OpenLoginPopup } from '../../../../../.storybook/mocks/loginPopup';
import { answerDiscordDm } from '../DiscordDmPrompt/actions';
import { DISCORD_DM_ANSWER_FAILURE_MESSAGES } from '../DiscordDmPrompt/schema';
import { MainLayoutContent } from './MainLayoutContent';

import {
  checkRateLimitAction,
  createFeedbackAction,
} from '@/components/blocks/FeedbackModal/actions';
import { Modal } from '@/components/elements/modal';
import { VIEWER_UNAVAILABLE_MESSAGE } from '@/lib/authError';
import { RESEND_DELAYS_MS } from '@/lib/resendTiming';
import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Layouts/MainLayoutContent',
  component: MainLayoutContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/sessions' } },
  },
  args: {
    isAuthenticated: true,
    discordDmPrompt: null,
    children: <h1>セッション</h1>,
  },
  render: (args) => (
    <PageStoryFrame
      user={args.isAuthenticated ? pageStoryUser : null}
      discordDmPrompt={args.discordDmPrompt}
    >
      <MoveTracker>{args.children}</MoveTracker>
    </PageStoryFrame>
  ),
} satisfies Meta<typeof MainLayoutContent>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 画面に出してはいけない、通信の生のエラー文 */
const RAW_ERROR = 'TypeError: fetch failed';

/** 1回目と、裏での送り直しのすべてで、応答を届かなくする。 */
const loseAnswers = (loseOnce: () => void) => {
  for (const _ of [0, ...RESEND_DELAYS_MS]) loseOnce();
};

/** 画面に固定した部品が、ダイアログの幕より下の段にあることを確かめる。 */
const expectBelowBackdrop = async (
  canvasElement: HTMLElement,
  selector: string,
) => {
  const fixed = canvasElement.querySelector(selector);
  const backdrop = canvasElement.ownerDocument.querySelector(
    '[data-scope="dialog"][data-part="backdrop"]',
  );
  if (isNil(fixed) || isNil(backdrop)) {
    throw new Error('固定した部品かダイアログの幕が見つかりません');
  }
  await expect(Number(getComputedStyle(fixed).zIndex)).toBeLessThan(
    Number(getComputedStyle(backdrop).zIndex),
  );
};
export const SignedIn: Story = { name: 'ログイン済み' };
export const Guest: Story = {
  name: '未ログイン',
  args: { isAuthenticated: false },
};
/** PC の SideMenu をキーボードフォーカスで展開し、メイン領域の上に重なることを確認する。 */
export const SideMenuExpanded: Story = {
  name: 'サイドメニュー展開',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sideMenu = canvas.getByRole('complementary', {
      name: 'メインナビゲーション',
    });
    within(sideMenu).getByRole('link', { name: 'セッション' }).focus();
    await userEvent.tab();
    await expect(
      within(sideMenu).getByRole('link', { name: 'スケジュール' }),
    ).toHaveFocus();
  },
};

/** ダイアログを開いている間は、右下のクイック操作のボタンも幕の下で暗くなる。 */
export const DialogOpen: Story = {
  name: 'ダイアログ表示中',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  args: {
    children: (
      <>
        <h1>セッション</h1>
        <Modal open onOpenChange={fn()} title="参加を取り消しますか？">
          <p>取り消すと、もう一度申請が必要です。</p>
        </Modal>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectBelowBackdrop(
      canvasElement,
      ':has(> [aria-controls="desktop-quick-actions"])',
    );
  },
};

/** スマホでは、下のナビとクイック操作のボタンも幕の下で暗くなる。 */
export const DialogOpenMobile: Story = {
  ...DialogOpen,
  name: 'ダイアログ表示中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  play: async ({ canvasElement }) => {
    await expectBelowBackdrop(canvasElement, '[data-bottom-nav-collapsed]');
  },
};

/** 別ウィンドウでの認証が終わるまで、後ろの画面を操作できない。 */
export const LoginWaiting: Story = {
  name: 'ログイン中',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  args: {
    isAuthenticated: false,
    children: (
      <>
        <h1>セッション</h1>
        <OpenLoginPopup />
      </>
    ),
  },
};

/** 認証の問い合わせに失敗し、ログインしているかが分からない。 */
export const ViewerUnavailable: Story = {
  name: '利用者を確認できない',
  args: { isAuthenticated: false },
  render: (args) => (
    <PageStoryFrame user={null} isUnavailable>
      {args.children}
    </PageStoryFrame>
  ),
};

/** 認証を終えて、まだ登録していない人には、どの画面でも登録を求める。 */
export const SignupRequired: Story = {
  name: '初回登録',
  args: { isAuthenticated: false },
  render: (args) => (
    <PageStoryFrame
      user={null}
      signupAccount={{
        provider: 'discord',
        accountName: 'yuzu_trpg',
        userName: 'yuzu_trpg',
        displayName: 'ゆず',
        avatarUrl: null,
        discordId: '100000000000000001',
      }}
    >
      {args.children}
    </PageStoryFrame>
  ),
};

export const DiscordDmQuestion: Story = {
  name: 'Discordの通知の確認',
  args: {
    discordDmPrompt: { userId: pageStoryUser.userId, needsAnswer: true },
  },
};

export const DiscordDmAlreadyAnswered: Story = {
  ...DiscordDmQuestion,
  name: 'Discordの通知に別の画面で回答済み',
  beforeEach: () => {
    mocked(answerDiscordDm).mockResolvedValue(
      err({
        reason: 'already-answered',
        message: DISCORD_DM_ANSWER_FAILURE_MESSAGES['already-answered'],
      }),
    );
  },
};

/** 押すたびに、保存の失敗・利用者を確認できない・応答が届かない、の順で失敗し、その次で保存できる。 */
export const DiscordDmFailures: Story = {
  ...DiscordDmQuestion,
  name: 'Discordの通知の回答を保存できない',
  beforeEach: () => {
    const answer = mocked(answerDiscordDm);
    for (const message of [
      DISCORD_DM_ANSWER_FAILURE_MESSAGES.failed,
      VIEWER_UNAVAILABLE_MESSAGE,
    ]) {
      answer.mockImplementationOnce(async () => {
        await waitForMockAction();
        return err({ reason: 'failed', message });
      });
    }
    loseAnswers(() => answer.mockRejectedValueOnce(new Error(RAW_ERROR)));
  },
};

export const DiscordDmViewerChanged: Story = {
  ...DiscordDmQuestion,
  name: 'Discordの通知の回答中にログインの状態が変わった',
  beforeEach: () => {
    mocked(answerDiscordDm).mockResolvedValue(
      err({
        reason: 'viewer-changed',
        message: DISCORD_DM_ANSWER_FAILURE_MESSAGES['viewer-changed'],
      }),
    );
  },
};

/** 区分の主な操作が「シナリオを登録」になる。 */
export const ScenariosSection: Story = {
  name: 'シナリオの画面',
  args: { children: <h1>シナリオ</h1> },
  parameters: { nextjs: { navigation: { pathname: '/scenarios' } } },
};

/** PC のヘッダーとクイック操作の両方から、フィードバックのダイアログを開ける。 */
export const FeedbackSection: Story = {
  name: 'フィードバックの画面',
  args: { children: <h1>フィードバック</h1> },
  parameters: { nextjs: { navigation: { pathname: '/feedback' } } },
};

export const FeedbackRateLimited: Story = {
  ...FeedbackSection,
  name: 'フィードバックの画面（投稿上限）',
  beforeEach: () => {
    mocked(checkRateLimitAction).mockResolvedValue(
      ok({ isLimited: true, remaining: 0 }),
    );
  },
};

export const FeedbackDuplicatePost: Story = {
  ...FeedbackSection,
  name: 'フィードバックの画面（直前の投稿とほぼ同じ）',
  beforeEach: () => {
    mocked(createFeedbackAction).mockResolvedValue(
      err({
        message: '直前の投稿とほぼ同じ内容です。',
        previousPost: {
          feedbackId: '01KDTB0000000000000000000A',
          title: '募集一覧でシステムを2つ選ぶと、1件も出なくなる',
        },
      }),
    );
  },
};

/** 送るたびに、保存の失敗・未登録・利用者を確認できない・応答が届かない、の順で失敗し、その次で送れる。 */
export const FeedbackFailures: Story = {
  ...FeedbackSection,
  name: 'フィードバックの画面（送れない）',
  beforeEach: () => {
    const create = mocked(createFeedbackAction);
    for (const failure of [
      { message: 'フィードバックを送れませんでした' },
      {
        reason: 'unregistered',
        message:
          'フィードバックを送れませんでした。はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      },
      {
        reason: 'unavailable',
        message: `フィードバックを送れませんでした。${VIEWER_UNAVAILABLE_MESSAGE}`,
      },
    ] as const) {
      create.mockImplementationOnce(async () => {
        await waitForMockAction();
        return err(failure);
      });
    }
    loseAnswers(() => create.mockRejectedValueOnce(new Error(RAW_ERROR)));
  },
};
