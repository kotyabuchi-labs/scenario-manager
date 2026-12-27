import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { mockFeedbackDetail } from '../../__mocks__/feedbackDetailMocks';
import { FeedbackDetailHeader } from './FeedbackDetailHeader';

vi.mock('../../hooks/useVoteToggle', () => ({
  useVoteToggle: (
    _feedbackId: string,
    hasVoted: boolean,
    voteCount: number,
  ) => ({ hasVoted, voteCount, isPending: false, toggle: vi.fn() }),
}));

describe('フィードバック詳細の見出し', () => {
  afterEach(() => vi.useRealTimers());

  it('投稿タイトルを h1 にし、分類・状態・投稿者・投票数を出す', () => {
    render(
      <FeedbackDetailHeader
        feedback={mockFeedbackDetail}
        headingId="feedback-title"
        isModerator={false}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: mockFeedbackDetail.title }),
    ).toHaveAttribute('id', 'feedback-title');
    expect(screen.getByText('機能要望')).toBeVisible();
    expect(screen.getByText('対応予定')).toBeVisible();
    expect(screen.getByText(mockFeedbackDetail.user.nickname)).toBeVisible();
    expect(screen.getByRole('button', { name: '投票する' })).toHaveTextContent(
      '42',
    );
  });

  it('運営のみに優先度を表示する', () => {
    const { rerender } = render(
      <FeedbackDetailHeader
        feedback={mockFeedbackDetail}
        headingId="feedback-title"
        isModerator={false}
      />,
    );
    expect(screen.queryByText(/優先度/)).not.toBeInTheDocument();

    rerender(
      <FeedbackDetailHeader
        feedback={mockFeedbackDetail}
        headingId="feedback-title"
        isModerator
      />,
    );
    expect(screen.getByText('優先度 高')).toBeVisible();
  });

  it('投稿日と最終更新を日本時間で表示し、当年の日付だけ年を省略する', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-31T15:00:00Z'));
    const createdAt = '2025-11-17T15:00:00Z';
    const updatedAt = '2025-12-31T15:00:00Z';

    render(
      <FeedbackDetailHeader
        feedback={{ ...mockFeedbackDetail, createdAt, updatedAt }}
        headingId="feedback-title"
        isModerator={false}
      />,
    );
    expect(screen.getByText('2025年11月18日')).toHaveAttribute(
      'datetime',
      createdAt,
    );
    expect(screen.getByText('最終更新')).toContainElement(
      screen.getByText('1月1日'),
    );
    expect(screen.getByText('1月1日')).toHaveAttribute('datetime', updatedAt);
  });

  it('投稿日と最終更新は、DB の時差の無い日時を UTC として、日本時間の日付で出す', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    render(
      <FeedbackDetailHeader
        feedback={{
          ...mockFeedbackDetail,
          createdAt: '2025-11-17T16:11:00',
          updatedAt: '2025-11-19T16:11:00',
        }}
        headingId="feedback-title"
        isModerator={false}
      />,
    );

    expect(screen.getByText('2025年11月18日')).toBeVisible();
    expect(screen.getByText('2025年11月20日')).toBeVisible();
  });
});
