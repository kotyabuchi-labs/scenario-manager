import { render, screen, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';

import {
  createMySession,
  createUpcomingSession,
} from '../../__mocks__/sessionMocks';
import { SessionList } from './SessionList';

import type { Route } from 'next';
import type { UpcomingSession } from '../../interface';

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(),
}));

describe('SessionList', () => {
  it('履歴の詳細リンクのクエリを除いて現在地を判定する', () => {
    const gameSessionId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    vi.mocked(usePathname).mockReturnValue(
      `/sessions/history/${gameSessionId}`,
    );
    render(
      <SessionList
        sessions={[
          createMySession({ gameSessionId, sessionName: '過去のセッション' }),
        ]}
        getHref={(session) =>
          `/sessions/history/${session.gameSessionId}?roles=PLAYER` as Route
        }
      />,
    );

    const link = screen.getByRole('link', { name: '過去のセッション' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute(
      'href',
      `/sessions/history/${gameSessionId}?roles=PLAYER`,
    );
  });

  it('サーバーが選んだIDのカードにだけ次の開催を示す', () => {
    const next = createMySession({
      gameSessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      sessionName: '次の卓',
      scheduleDate: '2026-12-01',
      schedulePhase: 'CONFIRMED',
    });
    render(
      <SessionList
        sessions={[
          createMySession({
            scheduleDate: '2026-12-02',
            schedulePhase: 'CONFIRMED',
          }),
          next,
        ]}
        nextSession={{
          gameSessionId: next.gameSessionId,
          sessionName: next.sessionName,
          startsAt: '2026-12-01',
          today: '2026-12-01',
        }}
      />,
    );

    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('次の開催').closest('article')).toHaveTextContent(
      next.sessionName,
    );
  });
});

describe('SessionList のカード', () => {
  it('タイトルだけをリンクにし、人数・役割・確定時間・状態を別に表示する', () => {
    const session = createUpcomingSession({
      sessionName: '星降る夜の約束',
      scheduleDate: '2026-12-01',
      schedulePhase: 'CONFIRMED',
      sessionPhase: 'PREPARATION',
      scheduleTimeBlocks: [
        { startAt: '2026-11-30T16:00:00Z', endAt: '2026-11-30T19:00:00Z' },
      ],
      confirmedCount: 3,
      maxParticipantCount: 4,
      isHost: true,
      isOrganizer: true,
    });

    render(<SessionList sessions={[session]} />);

    const card = within(screen.getByRole('article'));
    const link = card.getByRole('link', { name: session.sessionName });
    expect(link).toHaveAttribute('href', `/sessions/${session.gameSessionId}`);
    expect(link).toHaveTextContent(session.sessionName);
    expect(card.getAllByRole('link')).toHaveLength(1);
    expect(card.queryByRole('button')).not.toBeInTheDocument();
    expect(card.getByText('詳細を見る').closest('a')).toBeNull();
    expect(card.getByText('クトゥルフ神話TRPG')).toBeVisible();
    expect(card.getByText('主催')).toBeVisible();
    expect(card.getByText('GM')).toBeVisible();
    expect(card.getByText('3 / 4人')).toBeVisible();
    expect(card.getByText('01:00〜04:00')).toBeVisible();
    expect(card.getByText('12月1日（火）').closest('time')).toHaveAttribute(
      'datetime',
      '2026-12-01',
    );
    expect(card.getByText('準備中')).toBeVisible();
  });

  const actionLabels = [
    '申請を確認',
    'スケジュールを提出',
    '承認待ち',
  ] satisfies UpcomingSession['actionLabel'][];
  it.each(
    actionLabels,
  )('日程未定のカードに「%s」と所要時間を表示する', (actionLabel) => {
    render(<SessionList sessions={[createUpcomingSession({ actionLabel })]} />);

    expect(screen.getByText('未定')).toBeVisible();
    expect(screen.getByText('約3〜4時間')).toBeVisible();
    expect(screen.getByText(actionLabel)).toBeVisible();
  });

  it('参加者上限が0で所要時間も無いときは、確定人数だけを表示する', () => {
    render(
      <SessionList
        sessions={[
          createUpcomingSession({
            scenario: null,
            confirmedCount: 2,
            maxParticipantCount: 0,
          }),
        ]}
      />,
    );

    expect(screen.getByText('2人')).toBeVisible();
    expect(screen.queryByText(/約|時間|\/ 0人/)).not.toBeInTheDocument();
  });

  it('長いタイトルと片方だけ分かる所要時間を表示する', () => {
    const session = createUpcomingSession({
      sessionName:
        '失われた王国と月明かりの図書館で出会う人々の物語、第三章「冬至の夜に届いた十年越しの手紙」',
      scenario: {
        name: '冬至の手紙',
        system: null,
        minPlaytime: null,
        maxPlaytime: 180,
      },
    });

    render(<SessionList sessions={[session]} />);

    expect(
      screen.getByRole('link', { name: session.sessionName }),
    ).toBeVisible();
    expect(screen.getByText('約3時間')).toBeVisible();
  });

  it('次の開催の日程を日付の箱に表示し、他の日程も残す', () => {
    const session = createUpcomingSession({
      scheduleDate: '2026-11-30',
      schedulePhase: 'CONFIRMED',
      scheduleTimeBlocks: [
        {
          startAt: '2026-11-30T20:00:00+09:00',
          endAt: '2026-11-30T23:00:00+09:00',
        },
        {
          startAt: '2026-12-01T21:00:00+09:00',
          endAt: '2026-12-02T01:00:00+09:00',
        },
      ],
    });

    render(
      <SessionList
        sessions={[session]}
        nextSession={{
          gameSessionId: session.gameSessionId,
          sessionName: session.sessionName,
          startsAt: '2026-12-01T21:00:00+09:00',
          today: '2026-12-01',
        }}
      />,
    );

    expect(screen.getByText('次の開催')).toBeInTheDocument();
    expect(screen.queryByText('直近')).toBeNull();
    expect(screen.getByText('12月1日（火）').closest('time')).toHaveAttribute(
      'datetime',
      '2026-12-01',
    );
    expect(screen.getByText('21:00〜12/2(水) 01:00')).toBeVisible();
    expect(screen.getByText('11/30(月)')).toBeVisible();
    expect(screen.getByText('20:00〜23:00')).toBeVisible();
  });
});
