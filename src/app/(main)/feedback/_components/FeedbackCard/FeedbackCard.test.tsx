import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { FeedbackCard } from './FeedbackCard';

vi.mock('../../hooks/useVoteToggle', () => ({
  useVoteToggle: (
    _feedbackId: string,
    initialHasVoted: boolean,
    initialVoteCount: number,
  ) => ({
    hasVoted: initialHasVoted,
    voteCount: initialVoteCount,
    isPending: false,
    toggle: vi.fn(),
  }),
}));

const href = `/feedback/${exampleFeedback.feedbackId}?mine=true` as const;

describe('フィードバックカード', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('タイトルだけをリンクにして投票ボタンをリンクの外に置く', () => {
    render(
      <FeedbackCard
        feedback={{ ...exampleFeedback, hasVoted: false }}
        href={href}
        viewerId={null}
      />,
    );

    const link = screen.getByRole('link', { name: exampleFeedback.title });
    const vote = screen.getByRole('button', { name: '投票する' });
    expect(screen.getAllByRole('link')).toEqual([link]);
    expect(link).toHaveAttribute('href', href);
    expect(link.textContent).toBe(exampleFeedback.title);
    expect(link).not.toContainElement(vote);
    expect(link).not.toContainElement(
      screen.getByText(exampleFeedback.user.nickname),
    );
    expect(vote).toHaveAttribute('aria-pressed', 'false');
  });

  it('投稿者と閲覧者が同じときに「あなたの投稿」を表示する', () => {
    const { rerender } = render(
      <FeedbackCard
        feedback={exampleFeedback}
        href={href}
        viewerId={exampleFeedback.userId}
      />,
    );
    expect(screen.getByText('あなたの投稿')).toBeVisible();

    rerender(
      <FeedbackCard
        feedback={exampleFeedback}
        href={href}
        viewerId="other-user"
      />,
    );
    expect(screen.queryByText('あなたの投稿')).not.toBeInTheDocument();

    rerender(
      <FeedbackCard feedback={exampleFeedback} href={href} viewerId={null} />,
    );
    expect(screen.queryByText('あなたの投稿')).not.toBeInTheDocument();
  });

  it('日本時間で当年の投稿だけ年を省略する', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-31T15:00:00Z'));
    const createdAt = '2025-12-31T15:00:00Z';
    const { rerender } = render(
      <FeedbackCard
        feedback={{ ...exampleFeedback, createdAt }}
        href={href}
        viewerId={null}
      />,
    );
    expect(screen.getByText('1月1日')).toHaveAttribute('datetime', createdAt);

    rerender(
      <FeedbackCard
        feedback={{ ...exampleFeedback, createdAt: '2025-11-17T15:00:00Z' }}
        href={href}
        viewerId={null}
      />,
    );
    expect(screen.getByText('2025年11月18日')).toBeVisible();
  });

  it('投稿日は、DB の時差の無い日時を UTC として、日本時間の日付で出す', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    render(
      <FeedbackCard
        feedback={{ ...exampleFeedback, createdAt: '2025-11-17T16:11:00' }}
        href={href}
        viewerId={null}
      />,
    );

    expect(screen.getByText('2025年11月18日')).toBeVisible();
  });
});
