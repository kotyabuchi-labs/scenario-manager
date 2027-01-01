import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { mockComments } from '../../__mocks__/feedbackDetailMocks';
import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { CommentSection } from './CommentSection';

import { AuthProvider } from '@/context';

import type { ComponentProps } from 'react';
import type { AuthUser } from '@/context';

vi.mock('../../actions', () => ({ createCommentAction: vi.fn() }));

const member: AuthUser = {
  userId: 'comment-viewer',
  userName: 'viewer',
  discordId: null,
  nickname: '閲覧者',
  avatar: null,
  role: 'MEMBER',
};

const feedbackId = exampleFeedback.feedbackId;

type CommentSectionProps = ComponentProps<typeof CommentSection>;

const renderComments = (
  props: Partial<CommentSectionProps> = {},
  viewer = member,
) =>
  render(
    <AuthProvider initialUser={viewer}>
      <CommentSection
        feedbackId={feedbackId}
        comments={mockComments}
        isLoggedIn
        {...props}
      />
    </AuthProvider>,
  );

describe('コメント欄', () => {
  it('古い順に並べ、運営のコメントだけにバッジを表示する', () => {
    renderComments({ comments: [...mockComments].reverse() });

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(mockComments.length);
    for (const [index, comment] of mockComments.entries()) {
      const item = items[index];
      expect(item).toHaveTextContent(comment.content);
      if (comment.isOfficial) {
        expect(item).toHaveTextContent('運営チーム');
        expect(item).not.toHaveTextContent(comment.user.nickname);
      } else {
        expect(item).toHaveTextContent(comment.user.nickname);
        expect(item).not.toHaveTextContent('運営チーム');
      }
    }
    expect(
      screen.queryByRole('button', { name: '新しい順' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '古い順' }),
    ).not.toBeInTheDocument();
  });

  it('コメントの後ろにモックの文言で入力欄を表示する', () => {
    renderComments();

    const textbox = screen.getByRole('textbox', { name: 'コメント' });
    const list = screen.getByRole('list');
    expect(list.compareDocumentPosition(textbox)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(textbox).toHaveAttribute(
      'placeholder',
      '例: スマホの募集一覧でも、同じことが起きました',
    );
    expect(screen.getByRole('button', { name: 'コメントする' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'コメントする' }),
    ).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/通知が届きます/)).not.toBeInTheDocument();
  });

  it('未ログインでは投稿欄を表示しない', () => {
    renderComments({ comments: [], isLoggedIn: false });

    expect(screen.getByText('まだコメントはありません')).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'コメント' }),
    ).not.toBeInTheDocument();
  });

  it(
    '運営には、コメントに付く「運営チーム」の札を送るボタンの横に表示する',
    {
      meta: { criteria: ['feedback.comment.moderator-badge-preview'] },
    },
    () => {
      renderComments({ comments: [] }, { ...member, role: 'MODERATOR' });

      expect(screen.getByText('運営チーム')).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'コメントする' }),
      ).toHaveAccessibleDescription('運営チーム');
    },
  );

  it('コメントの日付は、DB の日時を日本時間の日付で出す', () => {
    renderComments({
      comments: mockComments.slice(0, 1).map((comment) => ({
        ...comment,
        createdAt: '2025-11-17T16:11:00+00:00',
      })),
    });

    expect(screen.getByText('2025年11月18日')).toBeVisible();
  });
});
