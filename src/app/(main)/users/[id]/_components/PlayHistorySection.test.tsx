// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { completedPlayRecord, ownUserViewModel } from '../__mocks__/userDetail';
import { PlayHistorySection } from './PlayHistorySection';

describe('PlayHistorySection', () => {
  it('すべての記録からGM・PLの記録に切り替える', async () => {
    const user = userEvent.setup();
    render(<PlayHistorySection playHistory={ownUserViewModel.playHistory} />);

    expect(
      screen.getByRole('radio', { name: 'すべて', checked: true }),
    ).toBeVisible();
    expect(screen.getByText('廃線ラストトレイン卓')).toBeVisible();
    expect(screen.getByText('雨音の図書館')).toBeVisible();

    await user.click(screen.getByRole('radio', { name: 'GM' }));
    expect(
      screen.getByRole('radio', { name: 'GM', checked: true }),
    ).toBeVisible();
    expect(screen.getByText('廃線ラストトレイン卓')).toBeVisible();
    expect(screen.queryByText('雨音の図書館')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'PL' }));
    expect(screen.getByText('雨音の図書館')).toBeVisible();
    expect(screen.queryByText('廃線ラストトレイン卓')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: '2026年9月' }),
    ).not.toBeInTheDocument();
  });

  it('選択中の役割をもう一度押しても未選択にならない', async () => {
    const user = userEvent.setup();
    render(<PlayHistorySection playHistory={ownUserViewModel.playHistory} />);

    await user.click(screen.getByRole('radio', { name: 'すべて' }));

    expect(
      screen.getByRole('radio', { name: 'すべて', checked: true }),
    ).toBeVisible();
    expect(screen.getByText('雨音の図書館')).toBeVisible();
  });

  it('選んだ役割に記録が無いときは空の案内を表示する', async () => {
    const user = userEvent.setup();
    render(
      <PlayHistorySection
        playHistory={[
          { heading: '2026年11月', records: [completedPlayRecord] },
        ]}
      />,
    );

    await user.click(screen.getByRole('radio', { name: 'PL' }));

    expect(
      screen.getByText('この役割で遊んだセッションはまだありません。'),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: '2026年11月' }),
    ).not.toBeInTheDocument();
  });
});
