// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HistoryYearSummary } from './HistoryYearSummary';

afterEach(cleanup);

describe('HistoryYearSummary', () => {
  it('4つの指標を単位付きで表示し、分を時間に四捨五入する', () => {
    render(
      <HistoryYearSummary
        summary={{
          sessionCount: 24,
          keeperCount: 9,
          playMinutes: 5730,
          companionCount: 17,
        }}
        isLoading={false}
        isError={false}
      />,
    );

    const summary = within(
      screen.getByRole('region', { name: '今年のまとめ' }),
    );
    for (const [label, value] of [
      ['今年遊んだセッション', '24回'],
      ['GMをした回数', '9回'],
      ['遊んだ時間', '96時間'],
      ['いっしょに遊んだ人', '17人'],
    ] as const) {
      expect(summary.getByText(label).nextElementSibling).toHaveTextContent(
        value,
      );
    }
  });

  it('失敗の案内を表示し、再試行を呼び出す', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<HistoryYearSummary isLoading={false} isError onRetry={onRetry} />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('今年のまとめを取得できませんでした');
    await user.click(within(alert).getByRole('button', { name: '再試行' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
