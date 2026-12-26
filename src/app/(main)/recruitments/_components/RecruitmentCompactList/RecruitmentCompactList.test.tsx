import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { createPublicSession } from '../../../sessions/__mocks__/sessionMocks';
import { RecruitmentCompactList } from './RecruitmentCompactList';

import type { ComponentProps } from 'react';

const selected = createPublicSession({
  sessionName: '月蝕の灯台守 新規PL募集',
  scheduleDate: '2026-12-13',
});
const other = createPublicSession({
  gameSessionId: '01HSESSION0000000000000002',
  sessionName: '最終列車の乗客名簿',
});
const listQuery = '?dateFrom=2026-12-01';
const defaultProps = {
  sessions: [selected, other],
  selectedSessionId: selected.gameSessionId,
  listQuery,
  filters: {
    systems: [],
    isLoggedIn: false,
    values: {
      following: false,
      q: '',
      systems: [],
      phases: ['RECRUITING', 'PREPARATION'],
      dateFrom: '2026-12-01',
    },
    onChange: () => true,
  },
  publicSort: 'date_asc',
  totalCount: 2,
} satisfies ComponentProps<typeof RecruitmentCompactList>;

describe('RecruitmentCompactList', () => {
  it('初回取得中は読み上げから隠した行のスケルトンを並べる', () => {
    render(
      <RecruitmentCompactList
        {...defaultProps}
        sessions={[]}
        isLoading
        isInitialLoading
      />,
    );

    const loading = within(
      screen.getByRole('navigation', { name: '募集' }),
    ).getByRole('status', { name: '募集を読み込み中' });
    expect(loading).not.toHaveAttribute('aria-busy');
    const rows = within(loading).getAllByRole('listitem', { hidden: true });
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row).toHaveAttribute('aria-hidden', 'true');
    }
    expect(within(loading).queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('再取得中も表示済みの行を保持し、一覧が読み込み中であることを伝える', () => {
    render(<RecruitmentCompactList {...defaultProps} isLoading />);

    const list = screen.getByRole('list');
    expect(list).toHaveAttribute('aria-busy', 'true');
    expect(
      within(list).getByRole('link', { name: /月蝕の灯台守/ }),
    ).toBeVisible();
    expect(
      screen.queryByRole('status', { name: '募集を読み込み中' }),
    ).not.toBeInTheDocument();
  });

  it('ナビゲーションに戻るリンク、見出しと総件数、絞り込み、条件の要約を表示する', () => {
    render(<RecruitmentCompactList {...defaultProps} />);

    const nav = within(screen.getByRole('navigation', { name: '募集' }));
    expect(nav.getByRole('link', { name: '一覧に戻る' })).toBeVisible();
    expect(nav.getByRole('heading', { level: 2, name: '募集' })).toBeVisible();
    expect(nav.getByText('2')).toBeVisible();
    expect(nav.getByRole('button', { name: /^絞り込み/ })).toBeVisible();
    expect(
      nav.getByText('募集中・準備中 / 12月1日から / 開催日順'),
    ).toBeVisible();
  });

  it('開催日、システム、タイトルと残り席を表示し、開いている行だけを現在位置にする', () => {
    render(<RecruitmentCompactList {...defaultProps} />);

    const activeLink = screen.getByRole('link', { name: /月蝕の灯台守/ });
    expect(activeLink).toHaveAttribute('aria-current', 'page');
    expect(activeLink).toHaveAttribute(
      'href',
      `/recruitments/${selected.gameSessionId}${listQuery}`,
    );
    expect(
      within(activeLink).getByText('12月').closest('time'),
    ).toHaveAttribute('datetime', '2026-12-13');
    expect(within(activeLink).getByText('日')).toBeVisible();
    expect(activeLink).toHaveAccessibleName(/12月13日（日）/);
    expect(within(activeLink).getByText(selected.systemName)).toBeVisible();
    expect(within(activeLink).getByText('残り2席')).toBeVisible();
    expect(activeLink).toHaveTextContent(
      `${selected.systemName}月蝕の灯台守 新規PL募集残り2席`,
    );
    const otherLink = screen.getByRole('link', { name: /最終列車の乗客名簿/ });
    expect(otherLink).not.toHaveAttribute('aria-current');
  });

  it('一覧に戻るリンクは検索条件を引き継ぐ', () => {
    render(<RecruitmentCompactList {...defaultProps} />);

    expect(screen.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      `/recruitments${listQuery}`,
    );
  });

  it('絞り込みボタンでダイアログを開き、条件を変えていなければ件数ボタンで閉じる', async () => {
    const user = userEvent.setup();
    render(<RecruitmentCompactList {...defaultProps} />);

    const trigger = screen.getByRole('button', { name: /^絞り込み/ });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      within(dialog).getByRole('searchbox', { name: 'キーワード' }),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: '2件を表示' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('もっと見るボタンで次のページを要求する', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    render(
      <RecruitmentCompactList
        {...defaultProps}
        hasMore
        totalCount={3}
        onLoadMore={onLoadMore}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
