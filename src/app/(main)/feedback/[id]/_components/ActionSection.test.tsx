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

import { createForEachCase } from '@/__tests__/helpers/forEachCase';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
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

  it(
    '応答が返るまで重ねて送らず、返らなければ、結果を確認し直すよう知らせて入力を残す',
    {
      meta: {
        criteria: ['feedback.error.delete-unconfirmed'],
        commonEvidence: ['feedback-moderator-delete-submit-unconfirmed'],
      },
    },
    async () => {
      await createForEachCase({
        setUp: () => vi.clearAllMocks(),
        tearDown: () => undefined,
      })([false, true], async (isModerator) => {
        const action = isModerator
          ? vi.mocked(deleteFeedbackAsModeratorAction)
          : vi.mocked(deleteFeedbackAction);
        const response = Promise.withResolvers<never>();
        action.mockReturnValueOnce(response.promise);
        const { user, content, input, confirm } = await openDeleteDialog({
          isAuthor: !isModerator,
          isModerator,
        });
        const reason = content.queryByRole('textbox', { name: /削除の理由/ });
        if (!isNil(reason)) await user.type(reason, '中傷のため');
        await user.type(input, '削除する');

        await user.click(confirm);
        await waitFor(() => expect(action).toHaveBeenCalledOnce());
        await user.click(confirm);
        await user.type(input, '{Enter}');
        response.reject(new Error('network'));

        const alert = await content.findByRole('alert');
        expect(alert).toHaveTextContent(
          /^結果を確認できませんでした。ページを再読み込みして確かめてください$/,
        );
        expect(alert.nextElementSibling).toContainElement(confirm);
        expect(input).toHaveValue('削除する');
        if (!isNil(reason)) expect(reason).toHaveValue('中傷のため');
        expect(action).toHaveBeenCalledExactlyOnceWith(
          authorFeedback.feedbackId,
          ...(isModerator ? ['中傷のため'] : []),
        );
      });
    },
  );
});
