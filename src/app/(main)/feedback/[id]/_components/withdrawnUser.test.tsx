import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import {
  mockComments,
  mockFeedbackDetail,
} from '../../__mocks__/feedbackDetailMocks';
import { FeedbackDetail } from './FeedbackDetail';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../actions', () => ({ createCommentAction: vi.fn() }));
vi.mock('../../hooks/useVoteToggle', () => ({
  useVoteToggle: () => ({
    hasVoted: false,
    voteCount: 0,
    isPending: false,
    toggle: vi.fn(),
  }),
}));
vi.mock('./ActionSection', () => ({ ActionSection: () => null }));

it(
  '投稿者とコメントを書いた人が退会したあとも、投稿とコメントは残り、名前の代わりに「退会した利用者」と表示する',
  {
    meta: {
      criteria: [
        'feedback.detail.withdrawn-user',
        'settings.withdrawal.done.name#feedback',
      ],
    },
  },
  () => {
    const [withdrawnComment, officialComment, memberComment] = mockComments;
    if (!withdrawnComment || !officialComment || !memberComment)
      throw new Error('コメントの見本が足りません');

    render(
      <FeedbackDetail
        feedback={{
          ...mockFeedbackDetail,
          user: null,
          comments: [
            { ...withdrawnComment, user: null },
            officialComment,
            memberComment,
          ],
        }}
        isAuthor={false}
        isLoggedIn={false}
        isModerator={false}
        listQuery=""
      />,
    );

    const title = screen.getByRole('heading', {
      level: 1,
      name: mockFeedbackDetail.title,
    });
    const header = title.closest('header');
    if (!header) throw new Error('投稿の見出しがありません');
    expect(within(header).getByText('退会した利用者')).toBeVisible();

    const items = within(
      screen.getByRole('region', { name: 'コメント' }),
    ).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    const [withdrawnItem, , memberItem] = items;
    expect(withdrawnItem).toHaveTextContent(withdrawnComment.content);
    expect(withdrawnItem).toHaveTextContent('退会した利用者');
    expect(withdrawnItem?.querySelector('img, a')).toBeNull();
    expect(memberItem).toHaveTextContent('じろう');
    expect(memberItem).not.toHaveTextContent('退会した利用者');
  },
);
