import { expect, mocked, within } from 'storybook/test';

import {
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
} from '../../actions';
import { DELETE_FAILED_MESSAGE } from '../../messages';
import { ActionSection } from './ActionSection';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/ActionSection',
  component: ActionSection,
  parameters: {
    layout: 'padded',
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/feedback/01JFEEDBACK0001',
      },
    },
  },
} satisfies Meta<typeof ActionSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const openDeleteDialog = async ({
  canvasElement,
  userEvent,
}: Parameters<NonNullable<Story['play']>>[0]) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', {
      name: 'このフィードバックを削除',
    }),
  );
  const dialog = await within(canvasElement.ownerDocument.body).findByRole(
    'alertdialog',
    { name: 'フィードバックを削除しますか？' },
  );
  const content = within(dialog);

  return {
    content,
    input: content.getByRole('textbox', {
      name: '確認のため「削除する」と入力してください',
    }),
    confirm: content.getByRole('button', { name: '削除する' }),
  };
};

const authorNewArgs = {
  feedbackId: '01JFEEDBACK0001',
  isAuthor: true,
  isModerator: false,
  status: 'NEW',
  feedback: {
    category: 'FEATURE',
    title: 'ダークモードに対応してほしい',
    description: '夜間に使用する際、画面が明るすぎて目が疲れます。',
  },
} satisfies NonNullable<Story['args']>;

/** 自分の投稿（NEW） - 編集・削除両方表示 */
export const AuthorNew: Story = { name: '作者・新規', args: authorNewArgs };

export const DeleteConfirmation: Story = {
  name: '削除の確認',
  args: authorNewArgs,
  play: async (context) => {
    const { input, confirm } = await openDeleteDialog(context);

    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await context.userEvent.click(confirm);
    await context.userEvent.type(input, '削除{Enter}');
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await expect(deleteFeedbackAction).not.toHaveBeenCalled();
    await context.userEvent.clear(input);
  },
};

export const DeleteError: Story = {
  name: '削除失敗',
  args: authorNewArgs,
  beforeEach: () => {
    mocked(deleteFeedbackAction).mockResolvedValueOnce(
      err({ message: DELETE_FAILED_MESSAGE }),
    );
  },
  play: async (context) => {
    const { content, input, confirm } = await openDeleteDialog(context);

    await context.userEvent.type(input, '削除する');
    await expect(confirm).not.toHaveAttribute('aria-disabled');
    await context.userEvent.click(confirm);

    await expect(await content.findByRole('alert')).toHaveTextContent(
      '投稿を削除できませんでした。時間をおいて再度お試しください',
    );
    await expect(input).toHaveValue('削除する');
  },
};

/** 自分の投稿（TRIAGED） - 編集のみ表示 */
export const AuthorTriaged: Story = {
  name: '作者・確認済み',
  args: {
    feedbackId: '01JFEEDBACK0002',
    isAuthor: true,
    isModerator: false,
    status: 'TRIAGED',
    feedback: {
      category: 'BUG',
      title: 'タグフィルタの不具合',
      description: '複数タグ選択時にAND検索にならない。',
    },
  },
};

/** 自分の投稿（PLANNED以降） - 操作不可（非表示） */
export const AuthorPlanned: Story = {
  name: '作者・対応予定',
  args: {
    feedbackId: '01JFEEDBACK0003',
    isAuthor: true,
    isModerator: false,
    status: 'PLANNED',
    feedback: {
      category: 'FEATURE',
      title: 'ダークモード対応',
      description: '対応予定のため編集不可。',
    },
  },
};

/** 他人の投稿（非表示） */
export const NotAuthor: Story = {
  name: '作者以外',
  args: {
    feedbackId: '01JFEEDBACK0001',
    isAuthor: false,
    isModerator: false,
    status: 'NEW',
    feedback: {
      category: 'FEATURE',
      title: 'ダークモード対応',
      description: '他人の投稿なので操作不可。',
    },
  },
};

const moderatorArgs = {
  ...authorNewArgs,
  isAuthor: false,
  isModerator: true,
  status: 'PLANNED',
} satisfies NonNullable<Story['args']>;

/** 運営 - どの状態でも削除できる */
export const Moderator: Story = { name: '運営', args: moderatorArgs };

export const ModeratorDeleteConfirmation: Story = {
  name: '運営の削除の確認',
  args: moderatorArgs,
  play: async (context) => {
    const { content } = await openDeleteDialog(context);
    await expect(
      content.getByRole('textbox', { name: /削除の理由/ }),
    ).toBeVisible();
  },
};

export const ModeratorReasonRequired: Story = {
  name: '運営の削除・理由なし',
  args: moderatorArgs,
  play: async (context) => {
    const { content, input, confirm } = await openDeleteDialog(context);

    await context.userEvent.type(input, '削除する');
    await context.userEvent.click(confirm);

    await expect(
      await content.findByText('削除の理由を入力してください'),
    ).toBeVisible();
    await expect(deleteFeedbackAsModeratorAction).not.toHaveBeenCalled();
  },
};

/** 応答が返らず、消えたかどうかが分からない - もう一度は実行させず、一覧で確かめてもらう */
export const ModeratorDeleteUnconfirmed: Story = {
  name: '運営の削除・結果が不明',
  args: moderatorArgs,
  beforeEach: () => {
    mocked(deleteFeedbackAsModeratorAction).mockRejectedValueOnce(
      new Error('network'),
    );
  },
  play: async (context) => {
    const { content, input, confirm } = await openDeleteDialog(context);

    await context.userEvent.type(
      content.getByRole('textbox', { name: /削除の理由/ }),
      '個人の連絡先が書かれていたため',
    );
    await context.userEvent.type(input, '削除する');
    await context.userEvent.click(confirm);

    await expect(await content.findByRole('alert')).toHaveTextContent(
      '投稿を削除できたか確認できませんでした',
    );
    await expect(
      content.getByRole('button', { name: '一覧を確かめる' }),
    ).toBeVisible();
  },
};
export const ModeratorDeleteUnconfirmedMobile: Story = {
  ...ModeratorDeleteUnconfirmed,
  name: '運営の削除・結果が不明（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
