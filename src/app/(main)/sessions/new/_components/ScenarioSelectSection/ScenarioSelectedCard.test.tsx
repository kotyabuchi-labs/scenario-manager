import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { scenarioFixture } from './fixtures';
import { ScenarioSelectedCard } from './ScenarioSelectedCard';

describe('ScenarioSelectedCard', () => {
  it('システム、画像、人数、時間、HOの種類を表示する', () => {
    render(
      <ScenarioSelectedCard
        scenario={scenarioFixture}
        onClear={vi.fn()}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('heading', { name: scenarioFixture.name }),
    ).toBeInTheDocument();
    expect(screen.getByText(scenarioFixture.systemName)).toBeInTheDocument();
    expect(screen.getByAltText('')).toHaveAttribute(
      'src',
      expect.stringContaining('scenario-umibe.jpg'),
    );
    expect(
      screen.getByText('2〜3人 ・ 4〜5時間 ・ 秘匿HO'),
    ).toBeInTheDocument();
  });

  it('公開HOと画像なしのシナリオを変更・解除できる', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const onChange = vi.fn();
    render(
      <ScenarioSelectedCard
        scenario={{
          ...scenarioFixture,
          handoutType: 'PUBLIC',
          scenarioImageUrl: null,
        }}
        onClear={onClear}
        onChange={onChange}
      />,
    );

    expect(screen.getByText(/公開HO/)).toBeInTheDocument();
    expect(screen.queryByAltText('')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'シナリオを変更' }));
    await user.click(
      screen.getByRole('button', { name: 'シナリオの選択を外す' }),
    );
    expect(onChange).toHaveBeenCalledOnce();
    expect(onClear).toHaveBeenCalledOnce();
  });
});
