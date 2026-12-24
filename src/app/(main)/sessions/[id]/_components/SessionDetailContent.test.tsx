import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  completedSession,
  mockSession,
  mockTimeline,
  preparationSession,
} from '../__mocks__/detailMocks';
import { cancelSessionAction } from '../actions';
import { SessionDetailContent } from './SessionDetailContent';

import { ok } from '@/types/result';

import type { ComponentProps } from 'react';

vi.mock('../actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../actions')>()),
  cancelSessionAction: vi.fn(),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/sessions/session-1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const props = {
  session: completedSession,
  timeline: [],
  today: '2026-03-17',
  userRole: 'guest',
  currentUserId: null,
} satisfies ComponentProps<typeof SessionDetailContent>;

describe('SessionDetailContent', () => {
  it('詳細タイトルをレベル1の見出しとして表示する', () => {
    render(<SessionDetailContent {...props} />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: completedSession.sessionName,
      }),
    ).toBeInTheDocument();
  });

  it('本文のセクションを順に並べ、役割と見出しを分けて公開する', () => {
    render(
      <SessionDetailContent
        {...props}
        userRole="manager"
        timeline={mockTimeline}
      />,
    );
    const article = within(screen.getByRole('article'));
    expect(
      article
        .getAllByRole('heading', { level: 2 })
        .filter((heading) => !heading.closest('aside'))
        .map((heading) => heading.textContent),
    ).toEqual([
      '進行状況',
      '基本情報',
      '募集内容',
      '参加者',
      '会場・ツール',
      'GMメモ',
      'タイムライン',
    ]);
    expect(article.getAllByRole('separator')).toHaveLength(2);
    const memo = within(article.getByRole('region', { name: 'GMメモ' }));
    expect(memo.getByText('主催者だけに表示')).toBeVisible();
    expect(memo.getByRole('button', { name: 'GMメモを編集' })).toBeEnabled();
    expect(
      within(article.getByRole('region', { name: '募集内容' })).queryByText(
        '初心者歓迎',
        { exact: true },
      ),
    ).not.toBeInTheDocument();

    const tools = within(article.getByRole('region', { name: '会場・ツール' }));
    expect(
      tools.getByRole('link', { name: 'セッション用Discordサーバー' }),
    ).toHaveAttribute('href', 'https://discord.gg/example');
    expect(tools.getByText('Discord ・ discord.gg')).toBeVisible();
    expect(tools.getByRole('button', { name: 'リンクを追加' })).toBeEnabled();
    expect(
      tools.getByRole('button', { name: 'セッション用Discordサーバーを編集' }),
    ).toBeEnabled();
    expect(
      tools.getByRole('button', { name: 'セッション用Discordサーバーを削除' }),
    ).toBeEnabled();

    const timeline = within(
      article.getByRole('region', { name: 'タイムライン' }),
    );
    expect(timeline.getByRole('list').tagName).toBe('OL');
    const rows = timeline.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('プレイヤーBさんの参加を承認');
    expect(rows[0]?.querySelector('time')).toHaveTextContent('2月4日');
    expect(rows.at(-1)).toHaveTextContent('セッションを作成');
  });

  it('主催者の見出しに「あなたが主催」、基本情報にシナリオのリンクを表示する', () => {
    render(
      <SessionDetailContent
        {...props}
        session={{ ...completedSession, keeper: completedSession.creator }}
        userRole="manager"
        currentUserId={completedSession.creator.userId}
      />,
    );

    const title = screen.getByRole('heading', { level: 1 });
    const header = title.closest('header');
    if (!header || !completedSession.scenario) {
      throw new Error('見出し部またはシナリオがありません');
    }

    expect(within(header).getByText('あなたが主催')).toBeVisible();
    expect(within(header).getByText('初心者歓迎')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: '基本情報' })).getByRole(
        'link',
        {
          name: completedSession.scenario.name,
        },
      ),
    ).toHaveAttribute(
      'href',
      `/scenarios/${completedSession.scenario.scenarioId}`,
    );
    expect(
      screen.getByRole('region', { name: '進行状況' }),
    ).toBeInTheDocument();
  });

  it.each([
    'participant',
    'guest',
  ] as const)('%sには主催者チップと進行を表示しない', (userRole) => {
    render(<SessionDetailContent {...props} userRole={userRole} />);

    const header = screen.getByRole('heading', { level: 1 }).closest('header');
    if (!header) throw new Error('見出し部がありません');
    expect(within(header).queryByText('主催', { exact: true })).toBeNull();
    expect(
      screen.queryByRole('region', { name: '進行状況' }),
    ).not.toBeInTheDocument();
  });

  it('シナリオがないときは見出し部にシナリオの行を出さない', () => {
    render(
      <SessionDetailContent
        {...props}
        session={{ ...completedSession, scenario: null }}
      />,
    );

    const title = screen.getByRole('heading', { level: 1 });
    const header = title.closest('header');
    if (!header) throw new Error('見出し部がありません');

    expect(within(header).queryByText(/シナリオ/)).not.toBeInTheDocument();
  });

  it('複数の確定日程がある場合は日本時間の次の開催日を使う', () => {
    render(
      <SessionDetailContent
        {...props}
        today="2026-03-21"
        session={{
          ...preparationSession,
          scheduleTimeBlocks: [
            {
              startAt: '2026-03-21T11:00:00Z',
              endAt: '2026-03-21T14:00:00Z',
            },
            {
              startAt: '2026-03-20T11:00:00Z',
              endAt: '2026-03-20T14:00:00Z',
            },
          ],
        }}
      />,
    );

    const countdown = screen.getByRole('region', { name: '開催まで' });
    expect(within(countdown).getByText('今日')).toBeInTheDocument();
    expect(countdown).toHaveTextContent('3月21日（土） 20:00〜23:00');
    expect(
      screen.getByText('全2件の開催日程', { selector: 'summary' }),
    ).toBeInTheDocument();
  });

  it('主な操作を進行欄に出し、メニューから取り消しダイアログを開く', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    vi.mocked(cancelSessionAction).mockResolvedValueOnce(ok(undefined));
    render(
      <SessionDetailContent
        {...props}
        session={preparationSession}
        userRole="manager"
        currentUserId={mockSession.creator.userId}
      />,
    );

    const progress = screen.getByRole('region', { name: '進行状況' });
    expect(
      screen.queryByRole('region', {
        name: /参加を申請する|承認待ち|参加中のセッション/,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(progress).getByRole('link', { name: '確定日程を編集' }),
    ).toBeInTheDocument();
    await user.click(
      within(progress).getByRole('button', { name: 'セッションの操作' }),
    );

    const cancel = await screen.findByRole('menuitem', {
      name: 'セッションを取り消す',
    });
    expect(
      screen.queryByRole('menuitem', { name: /^キャンセル$/ }),
    ).not.toBeInTheDocument();
    await user.click(cancel);

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'セッションを取り消しますか？',
      }),
    );
    expect(dialog.getByText('この操作は取り消せません。')).toBeInTheDocument();

    const confirm = dialog.getByRole('button', {
      name: 'セッションを取り消す',
    });
    const confirmationInput = dialog.getByRole('textbox', {
      name: '確認のため「取り消す」と入力してください',
    });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(confirm);
    expect(cancelSessionAction).not.toHaveBeenCalled();

    await user.type(confirmationInput, '取り消す');
    expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    const reason = dialog.getByRole('textbox', { name: /取り消し理由/ });
    await user.type(reason, '急用');
    await user.click(confirm);
    await waitFor(() =>
      expect(cancelSessionAction).toHaveBeenCalledExactlyOnceWith(
        preparationSession.gameSessionId,
        { reason: '急用' },
      ),
    );
  });

  it('参加申請を案内の操作カードに1つだけ表示し、詳細のfooterを取り除く', () => {
    render(<SessionDetailContent {...props} session={mockSession} />);

    const aside = screen.getByRole('complementary', {
      name: 'セッションの案内',
    });
    const card = within(aside).getByRole('region', { name: '参加を申請する' });
    expect(
      within(card).getByRole('button', { name: '参加申請' }),
    ).toBeVisible();
    expect(screen.getAllByRole('button', { name: '参加申請' })).toHaveLength(1);
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.getByRole('article').querySelector('footer')).toBeNull();
  });
});
