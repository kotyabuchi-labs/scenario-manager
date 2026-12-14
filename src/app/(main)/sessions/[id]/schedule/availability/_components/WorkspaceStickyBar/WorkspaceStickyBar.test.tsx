import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceStickyBar } from './WorkspaceStickyBar';

describe('WorkspaceStickyBar', () => {
  const args = {
    summary: <p>時間帯の合計</p>,
    primaryActionLabel: '提出を保存',
  };

  it('キャンセル先がある場合は指定されたリンクを表示する', () => {
    render(<WorkspaceStickyBar {...args} cancelHref="/sessions" />);

    expect(screen.getByRole('link', { name: 'キャンセル' })).toHaveAttribute(
      'href',
      '/sessions',
    );
  });

  it('キャンセル先を省略でき、保存状態の変更をライブリージョンで通知する', () => {
    const { rerender } = render(<WorkspaceStickyBar {...args} />);

    expect(
      screen.queryByRole('link', { name: 'キャンセル' }),
    ).not.toBeInTheDocument();

    rerender(
      <WorkspaceStickyBar
        {...args}
        statusText="スケジュールを保存しました。"
      />,
    );

    expect(screen.getByText('スケジュールを保存しました。')).toHaveAttribute(
      'aria-live',
      'polite',
    );
  });

  it('成功用のライブリージョンを残し、失敗を別の警告として通知する', () => {
    const { rerender } = render(<WorkspaceStickyBar {...args} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    rerender(
      <WorkspaceStickyBar
        {...args}
        errorText="スケジュールを保存できませんでした。再度お試しください。"
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      'スケジュールを保存できませんでした。再度お試しください。',
    );
    expect(alert.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toBeEmptyDOMElement();
  });

  it('集計を表示し、サイドバーと保存の状態に応じて操作を更新する', async () => {
    const user = userEvent.setup();
    const onToggleSidebar = vi.fn();
    const onPrimaryAction = vi.fn();
    const sidebarProps = { sidebarToggleLabel: 'おすすめ', onToggleSidebar };
    const { rerender } = render(
      <WorkspaceStickyBar
        {...args}
        {...sidebarProps}
        onPrimaryAction={onPrimaryAction}
      />,
    );

    expect(screen.getByText('時間帯の合計')).toBeVisible();
    const toggle = screen.getByRole('button', { name: 'おすすめ' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(onToggleSidebar).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: '提出を保存' }));
    expect(onPrimaryAction).toHaveBeenCalledOnce();

    rerender(
      <WorkspaceStickyBar
        {...args}
        {...sidebarProps}
        sidebarOpen
        primaryDisabled
        primaryActionLabel="保存中..."
      />,
    );
    expect(
      screen.getByRole('button', { name: 'おすすめを閉じる' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: '保存中...' })).toBeDisabled();
  });
});
