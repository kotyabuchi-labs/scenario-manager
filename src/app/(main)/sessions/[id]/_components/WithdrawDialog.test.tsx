import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { withdrawFromSessionAction } from '../actions';
import { WithdrawDialog } from './WithdrawDialog';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../actions', () => ({
  withdrawFromSessionAction: vi.fn(),
}));

const renderDialog = async () => {
  render(
    <WithdrawDialog
      sessionId="01HSESSION0000000000000001"
      open
      onOpenChange={vi.fn()}
    />,
  );
  return within(
    await screen.findByRole('dialog', { name: 'セッションから辞退しますか？' }),
  );
};

describe('WithdrawDialog', () => {
  beforeEach(mockVisibleClientRects);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('開いたときに辞退の理由にフォーカスする', async () => {
    const dialog = await renderDialog();
    const reason = dialog.getByRole('textbox', { name: '辞退の理由' });

    await waitFor(() => expect(reason).toHaveFocus());
  });

  it('辞退の理由が空欄なら必須エラーを表示する', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    const reason = dialog.getByRole('textbox', { name: '辞退の理由' });

    expect(reason).toBeRequired();
    await user.click(dialog.getByRole('button', { name: '辞退する' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      '辞退理由を入力してください',
    );
    expect(withdrawFromSessionAction).not.toHaveBeenCalled();
  });
});
