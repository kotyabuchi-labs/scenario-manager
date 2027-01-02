import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  reviewByAuthor,
  reviewForScenario,
  spoilerReviewForScenario,
} from './fixtures';
import { ReviewCard } from './ReviewCard';

describe('ReviewCard（ユーザー詳細）', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date('2026-12-10T03:00:00Z'),
      toFake: ['Date'],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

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

  it(
    '隠しているときも、開いたあとの本文の上にも、同じ「ネタバレ」の札を出す',
    { meta: { criteria: ['scenarios.review.spoiler.badge-revealed'] } },
    async () => {
      const user = userEvent.setup();
      render(<ReviewCard {...spoilerReviewForScenario} />);
      expect(screen.getByText('ネタバレ')).toBeVisible();
      await user.click(screen.getByRole('button', { name: '表示する' }));
      expect(screen.getByText('ネタバレ')).toBeVisible();
    },
  );
});

describe('ReviewCard（シナリオ詳細）', () => {
  it(
    '投稿した人が退会したレビューは、本文を残し、名前の代わりに「退会した利用者」をリンクにせずに出す',
    {
      meta: {
        criteria: [
          'scenarios.review.list.withdrawn-user',
          'settings.withdrawal.done.name#review',
        ],
      },
    },
    () => {
      render(
        <ReviewCard
          {...reviewByAuthor}
          header={{ ...reviewByAuthor.header, user: null }}
          onToggleHidden={vi.fn()}
        />,
      );

      const review = screen.getByRole('article', {
        name: '退会した利用者のレビュー',
      });
      expect(review).toHaveTextContent(reviewByAuthor.review.openComment);
      expect(screen.getByText('退会した利用者')).toBeVisible();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(review.querySelector('img')).toBeNull();
      expect(
        screen.getByRole('button', {
          name: '退会した利用者のレビューを非表示',
        }),
      ).toBeVisible();
    },
  );
});
