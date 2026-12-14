import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionPhaseStepper } from './SessionPhaseStepper';

describe('SessionPhaseStepper', () => {
  it('現在の段にaria-currentを付け、済んだ段をチェックで示す', () => {
    render(<SessionPhaseStepper phase="PREPARATION" />);

    const progress = screen.getByRole('region', { name: '進行状況' });
    expect(
      within(progress).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('進行状況');

    const [recruiting, preparation, inProgress, completed] =
      within(progress).getAllByRole('listitem');
    expect(recruiting).toHaveTextContent('募集中（済み）');
    expect(recruiting?.querySelector('svg')).toBeInTheDocument();
    expect(recruiting).not.toHaveAttribute('aria-current');
    expect(preparation).toHaveTextContent('2準備中');
    expect(preparation).toHaveAttribute('aria-current', 'step');
    expect(inProgress).toHaveTextContent('3進行中');
    expect(inProgress).not.toHaveAttribute('aria-current');
    expect(completed).toHaveTextContent('4完了');
    expect(completed).not.toHaveAttribute('aria-current');
  });
});
