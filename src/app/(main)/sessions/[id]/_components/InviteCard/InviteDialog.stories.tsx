import { expect, mocked, within } from 'storybook/test';

import { mockUserSummaries } from '../../../memberSearch/__mocks__/userSummaries';
import { searchUsersAction } from '../../../memberSearch/actions';
import { mockParticipants, mockSession } from '../../__mocks__/detailMocks';
import {
  getInviteCandidatesAction,
  inviteToSessionAction,
} from '../../invite/actions';
import {
  INVITE_CANDIDATES_FAILED,
  INVITE_FAILED_MESSAGE,
} from '../../invite/messages';
import { InviteDialog } from './InviteDialog';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

type PlayContext = Parameters<NonNullable<Story['play']>>[0];

/** ダイアログを開く。 */
const openDialog = async ({ canvasElement, userEvent }: PlayContext) => {
  const page = within(canvasElement.ownerDocument.body);
  await userEvent.click(page.getByRole('button', { name: '招待を送る' }));
  return within(await page.findByRole('dialog', { name: '招待を送る' }));
};

/** フォロー中の2人を選ぶ。 */
const selectTwo = async (context: PlayContext) => {
  const dialog = await openDialog(context);
  for (const name of [/雨宮/, /れん/])
    await context.userEvent.click(
      await dialog.findByRole('checkbox', { name }),
    );
  return dialog;
};

const meta = {
  title: 'Pages/Sessions/詳細/Components/InviteDialog',
  component: InviteDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
  args: {
    sessionId: mockSession.gameSessionId,
    participants: mockSession.participants,
    organizerIds: [mockSession.creator.userId],
  },
  play: async (context) => {
    const dialog = await openDialog(context);
    await expect(
      await dialog.findByRole('group', { name: 'フォロー中' }),
    ).toBeVisible();
  },
} satisfies Meta<typeof InviteDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 検索する前は、フォロー中の人が並ぶ。 */
export const Default: Story = { name: '既定' };

export const Selected: Story = {
  name: '2人を選択',
  play: async (context) => {
    await selectTwo(context);
  },
};

export const MobileSelected: Story = {
  ...Selected,
  name: '2人を選択（スマホ）',
  globals: { viewport: { value: 'smartphone390' } },
};

/** 参加中・申請中・招待済みの人は選べない。 */
export const Unavailable: Story = {
  name: '選べない人',
  beforeEach: () => {
    mocked(getInviteCandidatesAction).mockResolvedValue(
      ok({
        following: [
          ...mockUserSummaries,
          ...mockParticipants.map(({ user }) => ({
            user_id: user.userId,
            user_name: user.userName,
            nickname: user.nickname || user.userName,
            image: user.image,
          })),
        ],
        invitedUserIds: mockUserSummaries
          .slice(0, 1)
          .map(({ user_id }) => user_id),
      }),
    );
  },
};

/** 選んだあとに別の名前で探すと、選んだ人は「選択中」に残る。 */
export const SearchAfterSelect: Story = {
  name: '選んでから検索',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValue(
      ok(mockUserSummaries.slice(1, 2)),
    );
  },
  play: async (context) => {
    const dialog = await selectTwo(context);
    await context.userEvent.type(
      dialog.getByRole('textbox', { name: '利用者を探す' }),
      'kuro',
    );
    await expect(
      await dialog.findByRole('group', { name: '検索結果' }),
    ).toBeVisible();
    await expect(dialog.getByRole('group', { name: '選択中' })).toBeVisible();
  },
};

/** 誰もフォローしていないときは、検索欄だけを出す。 */
export const NoFollowing: Story = {
  name: 'フォロー中の人がいない',
  beforeEach: () => {
    mocked(getInviteCandidatesAction).mockResolvedValue(
      ok({ following: [], invitedUserIds: [] }),
    );
  },
  play: async (context) => {
    await openDialog(context);
  },
};

export const LoadFailed: Story = {
  name: '読み込み失敗',
  beforeEach: () => {
    mocked(getInviteCandidatesAction).mockResolvedValueOnce(
      err({ message: INVITE_CANDIDATES_FAILED }),
    );
  },
  play: async (context) => {
    const dialog = await openDialog(context);
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      INVITE_CANDIDATES_FAILED,
    );
  },
};

/** 応答を待っている間。閉じることも、もう一度送ることもできない。 */
export const Submitting: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(inviteToSessionAction).mockReturnValueOnce(new Promise(() => {}));
  },
  play: async (context) => {
    const dialog = await selectTwo(context);
    await context.userEvent.click(
      dialog.getByRole('button', { name: '2人に送る' }),
    );
    await expect(
      await dialog.findByRole('button', { name: '送っています...' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/** 送信に失敗し、選んだ利用者を残してエラーを表示する。 */
export const SubmitFailed: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(inviteToSessionAction).mockResolvedValueOnce(
      err({ message: INVITE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    const dialog = await selectTwo(context);
    await context.userEvent.click(
      dialog.getByRole('button', { name: '2人に送る' }),
    );
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      INVITE_FAILED_MESSAGE,
    );
    await expect(dialog.getByRole('checkbox', { name: /雨宮/ })).toBeChecked();
  },
};
