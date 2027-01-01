import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { applyToSessionAction } from '../actions';
import { ParticipationRequestDialog } from './ParticipationRequestDialog';

import { err } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../actions', () => ({
  applyToSessionAction: vi.fn(),
}));

const sessionId = '01HSESSION0000000000000001';
const scheduleLabel = '12月6日（土）20:00〜';

const renderDialog = async (hasKeeper = false) => {
  render(
    <ParticipationRequestDialog
      sessionId={sessionId}
      scenarioName="深海より還る声"
      system={{
        name: 'クトゥルフ神話TRPG',
        color: 'oklch(0.674 0.103 245)',
      }}
      hasKeeper={hasKeeper}
      participantCount={2}
      scheduleLabel={scheduleLabel}
      open
      onOpenChange={vi.fn()}
    />,
  );
  return within(
    await screen.findByRole('dialog', { name: 'セッションに参加申請' }),
  );
};

describe('ParticipationRequestDialog', () => {
  it('参加タイプのラジオグループに参加枠と説明を表示する', async () => {
    const dialog = await renderDialog();
    const types = within(
      dialog.getByRole('radiogroup', { name: '参加タイプ' }),
    );

    expect(
      types.getByRole('radio', { name: 'GMとして参加' }),
    ).not.toHaveAccessibleDescription();
    expect(
      types.getByRole('radio', { name: 'プレイヤーとして参加' }),
    ).toBeChecked();
    expect(
      types.getByRole('radio', { name: '観戦者として参加' }),
    ).toHaveAccessibleDescription('参加人数に含まれません');
    expect(
      dialog.getByText(`現2人（GM募集中） ・ ${scheduleLabel}`),
    ).toBeInTheDocument();
  });

  it('GMが決定済みのときはGMの枠を表示しない', async () => {
    const dialog = await renderDialog(true);
    expect(
      dialog.queryByRole('radio', { name: 'GMとして参加' }),
    ).not.toBeInTheDocument();
  });

  it('一言メッセージの文字数を入力に合わせて表示する', async () => {
    const user = userEvent.setup();
    const dialog = await renderDialog();
    const message = dialog.getByRole('textbox', { name: '一言メッセージ' });

    expect(dialog.getByText('0 / 200文字')).toBeInTheDocument();
    expect(message).toHaveAttribute('maxlength', '200');
    expect(message).not.toBeRequired();
    await user.type(message, 'よろしく！');
    expect(dialog.getByText('5 / 200文字')).toBeInTheDocument();
  });

  it('フッターにキャンセル、申請を送るの順で表示する', async () => {
    const dialog = await renderDialog();
    const cancel = dialog.getByRole('button', { name: 'キャンセル' });
    const submit = dialog.getByRole('button', { name: '申請を送る' });
    const footer = cancel.closest('footer');

    expect(footer).toBeInTheDocument();
    expect(submit.closest('footer')).toBe(footer);
    expect(cancel.compareDocumentPosition(submit)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('選んだ参加枠で申請し、失敗をダイアログ内で知らせる', async () => {
    const user = userEvent.setup();
    vi.mocked(applyToSessionAction).mockResolvedValueOnce(
      err({ message: '参加を申請できませんでした' }),
    );
    const dialog = await renderDialog();
    await user.click(dialog.getByRole('radio', { name: '観戦者として参加' }));
    await user.click(dialog.getByRole('button', { name: '申請を送る' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      '参加を申請できませんでした',
    );
    expect(applyToSessionAction).toHaveBeenCalledExactlyOnceWith(
      sessionId,
      {
        participantType: 'SPECTATOR',
        applicationMessage: '',
      },
      false,
    );
  });
});
