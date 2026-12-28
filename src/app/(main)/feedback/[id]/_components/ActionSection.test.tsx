import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { authorFeedback } from '../../__mocks__/feedbackMocks';
import { deleteFeedbackAction } from '../../actions';
import { ActionSection } from './ActionSection';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { err } from '@/types/result';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../actions', () => ({ deleteFeedbackAction: vi.fn() }));
vi.mock('@/components/blocks/FeedbackModal', () => ({
  FeedbackModal: () => null,
}));

const openDeleteDialog = async () => {
  const user = userEvent.setup();
  render(
    <ActionSection
      feedbackId={authorFeedback.feedbackId}
      isAuthor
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
    '削除に失敗しても応答が返らなくても、帯を表示し、ダイアログと確認の入力を保持する',
    { meta: { criteria: ['feedback.error.delete-failed-named#no-response'] } },
    async () => {
      await createForEachCase({
        setUp: () => vi.clearAllMocks(),
        tearDown: () => undefined,
      })(['server-failed', 'no-response'] as const, async (failure) => {
        const action = vi.mocked(deleteFeedbackAction);
        if (failure === 'no-response') {
          action.mockRejectedValueOnce(new Error('network'));
        } else {
          action.mockResolvedValueOnce(err(new Error('削除に失敗しました')));
        }
        const { user, dialog, content, input, confirm } =
          await openDeleteDialog();

        await user.type(input, '削除する');
        await user.click(confirm);

        const alert = await content.findByRole('alert');
        expect(alert).toHaveTextContent(
          '投稿を削除できませんでした。時間をおいて再度お試しください',
        );
        expect(alert.nextElementSibling).toContainElement(confirm);
        expect(dialog).toBeVisible();
        expect(input).toHaveValue('削除する');
        expect(deleteFeedbackAction).toHaveBeenCalledExactlyOnceWith(
          authorFeedback.feedbackId,
        );
      });
    },
  );
});
