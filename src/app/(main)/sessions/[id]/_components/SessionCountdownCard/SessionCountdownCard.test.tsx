import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { countConfirmedParticipants } from '../../../participantCount';
import { mockSession } from '../../__mocks__/detailMocks';
import { SessionCountdownCard } from './SessionCountdownCard';

import type { ComponentProps } from 'react';

const player = mockSession.participants[1];
if (!player) throw new Error('プレイヤーのテストデータが必要です');

const participants = [
  {
    ...player,
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    hasCharacterSheet: true,
    characterSheetUrl: null,
  },
  {
    ...player,
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    characterSheetUrl: 'https://example.com/sheet',
  },
  {
    ...player,
    participantType: 'PLAYER',
    participantStatus: 'CONFIRMED',
    hasCharacterSheet: false,
    characterSheetUrl: 'https://example.com/sheet',
  },
  {
    ...player,
    participantType: 'PLAYER',
    participantStatus: 'PENDING',
    hasCharacterSheet: true,
  },
  {
    ...player,
    participantType: 'KEEPER',
    participantStatus: 'CONFIRMED',
    hasCharacterSheet: true,
  },
  {
    ...player,
    participantType: 'SPECTATOR',
    participantStatus: 'CONFIRMED',
    hasCharacterSheet: true,
  },
] satisfies ComponentProps<
  typeof SessionCountdownCard
>['session']['participants'];

const props = {
  session: {
    sessionPhase: 'PREPARATION',
    maxParticipantCount: 5,
    participants,
  },
  schedule: {
    date: '2026-12-06',
    startTime: '20:00',
    endTime: '23:00',
    endDate: null,
  },
  today: '2026-12-02',
  confirmedCount: countConfirmedParticipants(participants),
  userRole: 'manager',
} satisfies ComponentProps<typeof SessionCountdownCard>;

const card = () => screen.getByRole('region', { name: '開催まで' });

describe('SessionCountdownCard', () => {
  it('開催までの日数、日時、参加確定数と、確定プレイヤーのキャラシ提出数を表示する', () => {
    render(<SessionCountdownCard {...props} />);

    expect(card()).toHaveTextContent('4日');
    expect(card()).toHaveTextContent('12月6日（日） 20:00〜23:00');
    expect(card()).toHaveTextContent('参加確定 4 / 5人');
    expect(card()).toHaveTextContent('キャラシ提出 2 / 3人');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { hidden: true })).toHaveAttribute(
      'aria-valuenow',
      '4',
    );
  });

  it('当日は今日と表示する', () => {
    render(<SessionCountdownCard {...props} today="2026-12-06" />);

    expect(screen.getByText('今日')).toBeInTheDocument();
  });

  it('日程未定と参加確定数を表示し、上限が0ならバーを表示しない', () => {
    render(
      <SessionCountdownCard
        {...props}
        session={{ ...props.session, maxParticipantCount: 0 }}
        schedule={null}
      />,
    );

    const undecided = screen.getByRole('region', { name: '開催日程' });
    expect(undecided).toHaveTextContent('未定');
    expect(undecided).toHaveTextContent('参加確定 4人');
    expect(
      screen.queryByRole('progressbar', { hidden: true }),
    ).not.toBeInTheDocument();
  });

  it.each([
    'participant',
    'guest',
  ] as const)('%sにはキャラシ提出数を表示しない', (userRole) => {
    render(<SessionCountdownCard {...props} userRole={userRole} />);

    expect(card()).not.toHaveTextContent('キャラシ提出');
  });

  it('予定日を過ぎたら表示しない', () => {
    render(<SessionCountdownCard {...props} today="2026-12-07" />);

    expect(
      screen.queryByRole('region', { name: '開催まで' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
  ] as const)('%sでは表示しない', (sessionPhase) => {
    render(
      <SessionCountdownCard
        {...props}
        session={{ ...props.session, sessionPhase }}
      />,
    );

    expect(
      screen.queryByRole('region', { name: '開催まで' }),
    ).not.toBeInTheDocument();
  });
});
