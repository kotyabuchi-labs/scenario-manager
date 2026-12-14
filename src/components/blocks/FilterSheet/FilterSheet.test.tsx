import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FilterSheet } from './FilterSheet';

describe('FilterSheet', () => {
  it('適用中の件数を表示し、絞り込みを開く操作を通知する', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();
    render(
      <FilterSheet
        activeFilterCount={2}
        totalCount={12}
        open={false}
        onOpenChange={handleOpenChange}
      >
        <p>状態</p>
      </FilterSheet>,
    );

    const trigger = screen.getByRole('button', {
      name: /^絞り込み\s*2件適用中$/,
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);

    expect(handleOpenChange).toHaveBeenCalledWith(true);
  });

  it('内容と追加操作を表示し、結果件数のボタンで閉じる操作を通知する', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();
    render(
      <FilterSheet
        activeFilterCount={1}
        totalCount={12}
        open
        onOpenChange={handleOpenChange}
        footerAction={<button type="button">条件をクリア</button>}
      >
        <p>状態</p>
      </FilterSheet>,
    );

    const dialog = within(screen.getByRole('dialog', { name: '絞り込み' }));
    expect(dialog.getByText('状態')).toBeInTheDocument();
    expect(
      dialog.getByRole('button', { name: '条件をクリア' }),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: '12件を表示' }));

    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });
});
