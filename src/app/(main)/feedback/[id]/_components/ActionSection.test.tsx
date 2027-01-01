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
    action.mockReturnValue(response.promise);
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

  it.each([
    { isModerator: false, sent: [] },
    { isModerator: true, sent: ['中傷のため'] },
  ])('削除の応答が返るまで重ねて送らず、送り直しても返らなければ、入力を残してもう一度実行できる（運営=$isModerator）', async ({
    isModerator,
    sent,
  }) => {
    const { alert, input, confirm, reason } = await loseResponse(isModerator);

    expect(alert).toHaveTextContent(
      /^サーバーに接続できず、投稿を削除できたか確認できませんでした$/,
    );
    expect(alert.nextElementSibling).toContainElement(confirm);
    expect(input).toHaveValue('削除する');
    if (isModerator) expect(reason).toHaveValue('中傷のため');
    await waitFor(() => expect(confirm).not.toHaveAttribute('aria-disabled'));
    const action = isModerator
      ? deleteFeedbackAsModeratorAction
      : deleteFeedbackAction;
    expect(vi.mocked(action).mock.calls).toEqual(
      [false, true, true].map((isResend) => [
        authorFeedback.feedbackId,
        ...sent,
        isResend,
      ]),
    );
  });
});
