import { expect, mocked, waitFor, within } from 'storybook/test';

import { mockUserSummaries } from '../../../memberSearch/__mocks__/userSummaries';
import { searchUsersAction } from '../../../memberSearch/actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../../../memberSearch/messages';
import { mockParticipants, mockSession } from '../../__mocks__/detailMocks';
import { addParticipantAction } from '../../actions';
import { ADD_PARTICIPANT_FAILED_MESSAGE } from '../../messages';
import { AddParticipantDialog } from './AddParticipantDialog';

import { err, ok } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

type PlayContext = Parameters<NonNullable<Story['play']>>[0];

/** ダイアログを開く。 */
const openDialog = async ({ canvasElement, userEvent }: PlayContext) => {
  const page = within(canvasElement.ownerDocument.body);
  await userEvent.click(page.getByRole('button', { name: '参加者を追加' }));
  return within(await page.findByRole('dialog', { name: '参加者を追加' }));
};

/** ダイアログを開き、利用者を探す。 */
const openAndSearch = async (context: PlayContext) => {
  const dialog = await openDialog(context);
  await context.userEvent.type(
    dialog.getByRole('textbox', { name: '利用者を探す' }),
    'ama',
  );
  return dialog;
};

/** 候補から雨宮を選ぶ。 */
const selectMember = async (context: PlayContext) => {
  const dialog = await openAndSearch(context);
  await context.userEvent.click(
    await dialog.findByRole('radio', { name: /雨宮/ }),
  );
  return dialog;
};

const meta = {
  title: 'Pages/Sessions/詳細/Components/AddParticipantDialog',
  component: AddParticipantDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions/story' } },
  },
  args: {
    sessionId: '01HSESSION0000000000000001',
    participants: mockSession.participants,
    hasKeeper: true,
    fullSeatLabel: null,
    onEditCapacity: () => {},
  },
  play: async (context) => {
    await openDialog(context);
  },
} satisfies Meta<typeof AddParticipantDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** 参加中・申請中の人は選べない。 */
export const Selected: Story = {
  name: '利用者を選択',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValue(
      ok([
        ...mockUserSummaries,
        ...mockParticipants.map(({ user }) => ({
          user_id: user.userId,
          user_name: user.userName,
          nickname: user.nickname || user.userName,
          image: user.image,
        })),
      ]),
    );
  },
  play: async (context) => {
    await selectMember(context);
  },
};

export const MobileSelected: Story = {
  ...Selected,
  name: '利用者を選択（スマホ）',
  globals: { viewport: { value: 'mobile1' } },
};

/** GM が決まっていないと、GM の枠も選べる。 */
export const WithoutKeeper: Story = {
  name: 'GM がいない',
  args: { hasKeeper: false },
};

export const Full: Story = {
  name: '席が埋まっている',
  args: { fullSeatLabel: '満席 4 / 4' },
};

export const NoMatch: Story = {
  name: '一致なし',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValue(ok([]));
  },
  play: async (context) => {
    const dialog = await openAndSearch(context);
    await expect(
      await dialog.findByText('一致する利用者がいません'),
    ).toBeVisible();
  },
};

/** 検索の応答を待っている間。検索欄に待っている印を出す。 */
export const Searching: Story = {
  name: '検索中',
  beforeEach: () => {
    mocked(searchUsersAction).mockReturnValueOnce(new Promise(() => {}));
  },
  play: async (context) => {
    const dialog = await openAndSearch(context);
    await waitFor(() =>
      expect(
        dialog.getByRole('textbox', { name: '利用者を探す' }),
      ).toHaveAttribute('aria-busy', 'true'),
    );
  },
};

export const SearchFailed: Story = {
  name: '検索失敗',
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValueOnce(
      err({ message: MEMBER_SEARCH_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    const dialog = await openAndSearch(context);
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      MEMBER_SEARCH_FAILED_MESSAGE,
    );
  },
};

/** 応答を待っている間。閉じることも、もう一度送ることもできない。 */
export const Submitting: Story = {
  name: '送信中',
  beforeEach: () => {
    mocked(addParticipantAction).mockReturnValueOnce(new Promise(() => {}));
  },
  play: async (context) => {
    const dialog = await selectMember(context);
    await context.userEvent.click(
      dialog.getByRole('button', { name: '参加を確定' }),
    );
    await expect(
      await dialog.findByRole('button', { name: '追加しています...' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

/** 送信に失敗し、選んだ利用者を残してエラーを表示する。 */
export const SubmitFailed: Story = {
  name: '送信失敗',
  beforeEach: () => {
    mocked(addParticipantAction).mockResolvedValueOnce(
      err({ message: ADD_PARTICIPANT_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    const dialog = await selectMember(context);
    await context.userEvent.click(
      dialog.getByRole('button', { name: '参加を確定' }),
    );
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      ADD_PARTICIPANT_FAILED_MESSAGE,
    );
    await expect(dialog.getByRole('radio', { name: /雨宮/ })).toBeChecked();
  },
};
