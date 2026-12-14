import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LabeledSwitch } from './LabeledSwitch';

const LABEL = '通知を受け取る';
const DESCRIPTION = '参加しているセッションに更新があるとお知らせします';

describe('LabeledSwitch', () => {
  it('名前と補足がスイッチに関連付けられる', () => {
    render(
      <LabeledSwitch
        label={LABEL}
        description={DESCRIPTION}
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('switch', { name: LABEL }),
    ).toHaveAccessibleDescription(DESCRIPTION);
  });

  it('補足を省略したときは説明を参照しない', () => {
    render(
      <LabeledSwitch label={LABEL} checked={false} onCheckedChange={vi.fn()} />,
    );

    expect(screen.getByRole('switch', { name: LABEL })).not.toHaveAttribute(
      'aria-describedby',
    );
  });

  it('クリックすると切り替え先の状態を通知する', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();
    render(
      <LabeledSwitch
        label={LABEL}
        checked={false}
        onCheckedChange={handleCheckedChange}
      />,
    );

    await user.click(screen.getByRole('switch', { name: LABEL }));

    expect(handleCheckedChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ checked: true }),
    );
  });

  it.each([
    LABEL,
    DESCRIPTION,
  ])('「%s」を押しても切り替え先の状態を通知する', async (text) => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();
    render(
      <LabeledSwitch
        label={LABEL}
        description={DESCRIPTION}
        checked={false}
        onCheckedChange={handleCheckedChange}
      />,
    );

    await user.click(screen.getByText(text));

    expect(handleCheckedChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ checked: true }),
    );
  });

  it('無効時はクリックしても切り替えを通知しない', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();
    render(
      <LabeledSwitch
        label={LABEL}
        checked={false}
        onCheckedChange={handleCheckedChange}
        disabled
      />,
    );

    const labeledSwitch = screen.getByRole('switch', { name: LABEL });
    expect(labeledSwitch).toBeDisabled();
    await user.click(labeledSwitch);

    expect(handleCheckedChange).not.toHaveBeenCalled();
  });
});
