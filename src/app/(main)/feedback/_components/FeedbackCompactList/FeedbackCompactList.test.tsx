import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exampleFeedback } from '../../__mocks__/feedbackMocks';
import { DEFAULT_FEEDBACK_FILTERS } from '../../searchParams';
import { FeedbackCompactList } from './FeedbackCompactList';

import type { ComponentProps } from 'react';

const other = {
  ...exampleFeedback,
  feedbackId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  title: 'タグ検索を改善してほしい',
  category: 'UI_UX',
  status: 'NEW',
  voteCount: 7,
} as const;

const props = {
  feedbacks: [exampleFeedback, other],
  selectedFeedbackId: exampleFeedback.feedbackId,
  listQuery: '',
  filters: {
    values: { ...DEFAULT_FEEDBACK_FILTERS, sort: 'votes' },
    onChange: vi.fn(),
    onClear: vi.fn(),
  },
  totalCount: 7,
} satisfies ComponentProps<typeof FeedbackCompactList>;

describe('FeedbackCompactList', () => {
  it('初回取得中は読み上げから隠した行のスケルトンを並べる', () => {
    render(
      <FeedbackCompactList
        {...props}
        feedbacks={[]}
        isLoading
        isInitialLoading
      />,
    );

    const loading = within(
      screen.getByRole('navigation', { name: 'フィードバック' }),
    ).getByRole('status', { name: 'フィードバックを読み込み中' });
    expect(loading).not.toHaveAttribute('aria-busy');
    const rows = within(loading).getAllByRole('listitem', { hidden: true });
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row).toHaveAttribute('aria-hidden', 'true');
    }
    expect(within(loading).queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('再取得中も表示済みの行を保持し、一覧が読み込み中であることを伝える', () => {
    render(<FeedbackCompactList {...props} isLoading />);

    const list = screen.getByRole('list');
    expect(list).toHaveAttribute('aria-busy', 'true');
    expect(
      within(list).getByRole('link', { name: exampleFeedback.title }),
    ).toBeVisible();
    expect(
      screen.queryByRole('status', { name: 'フィードバックを読み込み中' }),
    ).not.toBeInTheDocument();
  });

  it('票数と種類・タイトル・状態の3段を表示し、開いている行を現在位置にする', () => {
    render(<FeedbackCompactList {...props} />);

    const nav = within(
      screen.getByRole('navigation', { name: 'フィードバック' }),
    );
    const activeLink = nav.getByRole('link', { name: exampleFeedback.title });
    const otherLink = nav.getByRole('link', { name: other.title });

    expect(activeLink).toHaveAttribute('aria-current', 'page');
    expect(otherLink).not.toHaveAttribute('aria-current');
    expect(activeLink).toHaveAttribute(
      'href',
      `/feedback/${exampleFeedback.feedbackId}`,
    );
    expect(otherLink).toHaveAttribute('href', `/feedback/${other.feedbackId}`);
    expect(within(activeLink).getByText('42')).toBeVisible();
    expect(activeLink).toHaveTextContent(
      `機能要望${exampleFeedback.title}対応予定`,
    );
    expect(otherLink).toHaveTextContent(`画面・操作性${other.title}新規`);
    expect(activeLink).toHaveAccessibleDescription(
      '機能要望 対応予定 投票 42票',
    );
  });

  it('見出しと総件数、絞り込み、既定の条件要約、一覧へのリンクを表示する', () => {
    render(<FeedbackCompactList {...props} />);

    const nav = within(
      screen.getByRole('navigation', { name: 'フィードバック' }),
    );
    expect(
      nav.getByRole('heading', { level: 2, name: 'フィードバック' }),
    ).toBeVisible();
    const totalCount = nav.getByText('7', { selector: 'header *' });
    expect(totalCount).toBeVisible();
    expect(totalCount).toHaveTextContent(/^7件$/);
    expect(nav.getByRole('button', { name: '絞り込み' })).toBeVisible();
    expect(nav.getByText('すべて / 未完了 / 投票数順')).toBeVisible();
    expect(nav.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/feedback',
    );
  });

  it('絞り込みシートで一覧と同じ条件を変更できる', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FeedbackCompactList
        {...props}
        filters={{ ...props.filters, onChange }}
      />,
    );

    const trigger = screen.getByRole('button', { name: '絞り込み' });
    await user.click(trigger);
    const dialog = within(
      await screen.findByRole('dialog', { name: '絞り込み' }),
    );
    await user.click(dialog.getByRole('switch', { name: '自分の投稿だけ' }));
    expect(onChange).toHaveBeenCalledWith({ mine: true });
    await user.click(dialog.getByRole('button', { name: '7件を表示' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('適用中の条件を要約し、一覧と詳細のリンクに検索条件を引き継ぐ', () => {
    const listQuery =
      '?category=FEATURE&statuses=NEW,DONE&mine=true&q=tags&sort=newest';
    render(
      <FeedbackCompactList
        {...props}
        filters={{
          ...props.filters,
          values: {
            category: 'FEATURE',
            statuses: ['NEW', 'DONE'],
            q: 'tags',
            mine: true,
            sort: 'newest',
          },
        }}
        listQuery={listQuery}
      />,
    );

    expect(
      screen.getByText(
        '機能要望 / 新規・完了 / tags / 自分の投稿だけ / 新着順',
      ),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      `/feedback${listQuery}`,
    );
    expect(screen.getByRole('link', { name: other.title })).toHaveAttribute(
      'href',
      `/feedback/${other.feedbackId}${listQuery}`,
    );
  });

  it('状態が未選択で結果がない場合は要約と空の状態を表示する', () => {
    render(
      <FeedbackCompactList
        {...props}
        feedbacks={[]}
        filters={{
          ...props.filters,
          values: { ...props.filters.values, statuses: [] },
        }}
        totalCount={0}
      />,
    );

    expect(
      screen.getByText('すべて / 状態の選択なし / 投票数順'),
    ).toBeVisible();
    expect(
      screen.getByText('条件に合うフィードバックはありません'),
    ).toBeVisible();
  });

  it('もっと見るボタンで次のページを要求する', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    render(<FeedbackCompactList {...props} onLoadMore={onLoadMore} />);

    await user.click(screen.getByRole('button', { name: 'もっと見る' }));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
