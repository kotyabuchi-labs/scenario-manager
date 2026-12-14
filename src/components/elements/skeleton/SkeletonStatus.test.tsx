import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SkeletonStatus } from './SkeletonStatus';
import { skeletonStatus_label } from './styles';

describe('SkeletonStatus', () => {
  it('読み込み中の文を通知し、表示用の子要素を読み上げから隠す', () => {
    const label = '項目を読み込み中';
    render(
      <SkeletonStatus label={label} className="placeholder-layout">
        <h2>項目</h2>
      </SkeletonStatus>,
    );

    const status = screen.getByRole('status', { name: label });
    const announcement = within(status).getByText(label);
    expect(status).not.toHaveAttribute('aria-busy');
    expect(announcement).toHaveClass(skeletonStatus_label);
    expect(announcement.closest('[aria-hidden="true"]')).toBeNull();

    expect(within(status).queryByRole('heading')).not.toBeInTheDocument();
    const placeholder = within(status).getByRole('heading', { hidden: true });
    expect(placeholder.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(placeholder.parentElement).toHaveAttribute('inert');
    expect(placeholder.parentElement).toHaveClass('placeholder-layout');
  });
});
