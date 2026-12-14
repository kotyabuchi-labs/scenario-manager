import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionStats } from './SessionStats';

const session = {
  maxParticipantCount: 4,
  scenario: {
    scenarioId: 'scenario-1',
    name: '深淵の呼び声',
    minPlaytime: 240,
    maxPlaytime: 300,
    system: null,
  },
};
const schedule = {
  date: '2026-12-06',
  startTime: '20:00',
  endTime: '00:00',
  endDate: '2026-12-07',
};

const valueFor = (term: string) => {
  const group = screen.getByText(term, { selector: 'dt' }).parentElement;
  if (!group) throw new Error(`${term}の値が見つかりません`);
  return within(group).getByRole('definition');
};

describe('SessionStats', () => {
  it('確定日程、確定人数と上限、想定時間を対応するラベルと表示する', () => {
    render(
      <SessionStats session={session} schedule={schedule} confirmedCount={3} />,
    );

    expect(valueFor('開催日')).toHaveTextContent('12月6日（日）');
    expect(valueFor('時間')).toHaveTextContent('20:00〜24:00');
    expect(valueFor('参加者')).toHaveTextContent('3 / 4人');
    expect(valueFor('想定時間')).toHaveTextContent('4〜5時間');
  });

  it('日程と想定時間がなく、参加上限が0のときに値を出し分ける', () => {
    render(
      <SessionStats
        session={{ scenario: null, maxParticipantCount: 0 }}
        schedule={null}
        confirmedCount={2}
      />,
    );

    expect(valueFor('開催日')).toHaveTextContent('未定');
    expect(valueFor('時間')).toHaveTextContent('未定');
    expect(valueFor('参加者')).toHaveTextContent(/^2人$/);
    expect(valueFor('想定時間')).toHaveTextContent('—');
  });

  it('開催日だけが決まっているときは時間を未定と表示する', () => {
    render(
      <SessionStats
        session={session}
        schedule={{
          ...schedule,
          startTime: null,
          endTime: null,
          endDate: null,
        }}
        confirmedCount={3}
      />,
    );

    expect(valueFor('開催日')).toHaveTextContent('12月6日（日）');
    expect(valueFor('時間')).toHaveTextContent('未定');
  });
});
