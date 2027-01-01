import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { authorFeedback } from '../../__mocks__/feedbackMocks';
import {
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
} from '../../actions';
import { ActionSection } from './ActionSection';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('../../actions', () => ({
  deleteFeedbackAction: vi.fn(),
  deleteFeedbackAsModeratorAction: vi.fn(),
}));
vi.mock('@/components/blocks/FeedbackModal', () => ({
  FeedbackModal: () => null,
}));

const openDeleteDialog = async (
  viewer = { isAuthor: true, isModerator: false },
) => {
  const user = userEvent.setup();
  render(
    <ActionSection
      feedbackId={authorFeedback.feedbackId}
      {...viewer}
      status="NEW"
      feedback={authorFeedback}
    />,
  );

  await user.click(
    screen.getByRole('button', { name: 'このフィードバックを削除' }),
  );
  const dialog = await screen.findByRole('alertdialog', {
    name: 'フィードバックを削除しますか？',
  });
  const content = within(dialog);

  return {
    user,
    dialog,
    content,
    input: content.getByRole('textbox', {
      name: '確認のため「削除する」と入力してください',
    }),
    confirm: content.getByRole('button', { name: '削除する' }),
  };
};

describe('作者の操作', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { isAuthor: true, status: 'NEW', canEdit: true, canDelete: true },
    { isAuthor: true, status: 'TRIAGED', canEdit: true, canDelete: false },
    { isAuthor: true, status: 'PLANNED', canEdit: false, canDelete: false },
    { isAuthor: false, status: 'NEW', canEdit: false, canDelete: false },
  ])('isAuthor=$isAuthor の $status では編集=$canEdit、削除=$canDelete', ({
    isAuthor,
    status,
    canEdit,
    canDelete,
  }) => {
    render(
      <ActionSection
        feedbackId={authorFeedback.feedbackId}
        isAuthor={isAuthor}
        isModerator={false}
        status={status}
        feedback={authorFeedback}
      />,
    );

    expect(
      Boolean(
        screen.queryByRole('button', { name: 'このフィードバックを編集' }),
      ),
    ).toBe(canEdit);
    expect(
      Boolean(
        screen.queryByRole('button', { name: 'このフィードバックを削除' }),
      ),
    ).toBe(canDelete);
  });

  it('確認の言葉が一致するまで削除できない', async () => {
    const { user, dialog, content, input, confirm } = await openDeleteDialog();

    expect(dialog).toHaveAccessibleDescription(
      `「${authorFeedback.title}」を削除します。`,
    );
    expect(within(dialog).getByRole('textbox')).toHaveAccessibleDescription(
      'この操作は取り消せません。 関連する投票・コメントもすべて削除されます。',
    );
    expect(
      content.getByText('関連する投票・コメントもすべて削除されます。'),
    ).toBeVisible();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');

    await user.click(confirm);
    await user.type(input, '削除{Enter}');

    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(deleteFeedbackAction).not.toHaveBeenCalled();

    await user.type(input, 'する');

    expect(confirm).not.toHaveAttribute('aria-disabled');
  });

  /** 削除を実行し、応答が返るまで重ねて押したあと、応答を失敗させる */
  const loseResponse = async (isModerator: boolean) => {
    const action = isModerator
      ? vi.mocked(deleteFeedbackAsModeratorAction)
      : vi.mocked(deleteFeedbackAction);
    const response = Promise.withResolvers<never>();
    action.mockReturnValueOnce(response.promise);
    const opened = await openDeleteDialog({
      isAuthor: !isModerator,
      isModerator,
    });
    const { user, content, input, confirm } = opened;
    const reason = content.queryByRole('textbox', { name: /削除の理由/ });
    if (!isNil(reason)) await user.type(reason, '中傷のため');
    await user.type(input, '削除する');

    await user.click(confirm);
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    await user.click(confirm);
    await user.type(input, '{Enter}');
    response.reject(new Error('network'));

    return { ...opened, reason, alert: await content.findByRole('alert') };
  };

  it(
    '応答が返るまで重ねて送らず、返らなければ、結果を確認し直すよう知らせて入力を残す',
    { meta: { criteria: ['feedback.error.author-delete-unconfirmed'] } },
    async () => {
      const { alert, input, confirm } = await loseResponse(false);

      expect(alert).toHaveTextContent(
        /^結果を確認できませんでした。ページを再読み込みして確かめてください$/,
      );
      expect(alert.nextElementSibling).toContainElement(confirm);
      expect(input).toHaveValue('削除する');
      expect(deleteFeedbackAction).toHaveBeenCalledExactlyOnceWith(
        authorFeedback.feedbackId,
      );
    },
  );

  it(
    '運営の削除で応答が返らなければ、もう一度は実行させず、一覧で確かめてもらう',
    {
      meta: {
        criteria: ['feedback.error.moderator-delete-unconfirmed'],
        commonEvidence: ['feedback-moderator-delete-submit-unconfirmed'],
      },
    },
    async () => {
      const { user, alert, content, reason } = await loseResponse(true);

      expect(alert).toHaveTextContent(
        /^投稿を削除できたか確認できませんでした$/,
      );
      // 知らせが出てから、確定のボタンが替わるまでに間がある
      const checkList = await content.findByRole('button', {
        name: '一覧を確かめる',
      });
      expect(content.queryByRole('button', { name: '削除する' })).toBeNull();
      expect(reason).toHaveValue('中傷のため');
      expect(deleteFeedbackAsModeratorAction).toHaveBeenCalledExactlyOnceWith(
        authorFeedback.feedbackId,
        '中傷のため',
      );

      await user.click(checkList);
      expect(push).toHaveBeenCalledExactlyOnceWith('/feedback');

      // 閉じて開き直すと、もう一度削除できる
      await user.click(content.getByRole('button', { name: '閉じる' }));
      await user.click(
        screen.getByRole('button', { name: 'このフィードバックを削除' }),
      );
      expect(
        await screen.findByRole('button', { name: '削除する' }),
      ).toBeVisible();
    },
  );
});
