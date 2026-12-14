import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { reviewForScenario, spoilerReviewForScenario } from './fixtures';
import { ReviewCard } from './ReviewCard';

describe('ReviewCard（ユーザー詳細）', () => {
  it('シナリオへのリンクと星評価、役割、投稿した月日を表示する', () => {
    render(<ReviewCard {...reviewForScenario} />);

    expect(screen.getByRole('link', { name: '雨音の図書館' })).toHaveAttribute(
      'href',
      '/scenarios/library',
    );
    expect(screen.getByRole('img', { name: '評価 5 / 5' })).toBeInTheDocument();
    expect(screen.getByText('11月9日').parentElement).toHaveTextContent(
      'PLとして遊んだ・11月9日',
    );
  });

  it('役割なしでは日付を表示する', () => {
    render(
      <ReviewCard
        {...reviewForScenario}
        header={{ ...reviewForScenario.header, role: null }}
      />,
    );

    expect(screen.getByText('11月9日').parentElement).toHaveTextContent(
      /^11月9日$/,
    );
  });

  it('ネタバレ本文は表示ボタンをキーボードで操作するまで隠す', async () => {
    const user = userEvent.setup();
    render(<ReviewCard {...spoilerReviewForScenario} />);

    const spoilerText = /終盤のラジオの演出/;
    const reveal = screen.getByRole('button', { name: '表示する' });
    expect(screen.queryByText(spoilerText)).not.toBeInTheDocument();

    await user.tab();
    await user.tab();
    expect(reveal).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(screen.getByText(spoilerText)).toHaveFocus();
    expect(reveal).not.toBeInTheDocument();
  });
});
