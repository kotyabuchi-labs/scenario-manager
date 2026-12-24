import { describe, expect, it } from 'vitest';

import { buildDayTimeline } from '../buildDayTimeline';

import type { ScheduleMember } from '../../../interface';

const date = new Date('2026-12-12T00:00+09:00');
const host: ScheduleMember = {
  userId: 'host',
  userName: 'みどり',
  participantType: 'KEEPER',
  isHost: true,
  isCurrentUser: true,
  hasSubmitted: true,
  isRequired: true,
};
const player: ScheduleMember = {
  ...host,
  userId: 'player',
  userName: 'あおい',
  participantType: 'PLAYER',
  isHost: false,
  isCurrentUser: false,
};
const spectator: ScheduleMember = {
  ...player,
  userId: 'spectator',
  userName: 'ひかり',
  participantType: 'SPECTATOR',
  isRequired: false,
};

const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 12, hour - 9, minute)).toISOString();

const block = (member: ScheduleMember, startAt: string, endAt: string) => ({
  userId: member.userId,
  startAt,
  endAt,
});

describe('buildDayTimeline', () => {
  it('既定の表示範囲を正午から翌2時にして2時間ごとの目盛りを返す', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [],
      blocks: [],
    });

    expect(timeline.windowStart).toBe(720);
    expect(timeline.windowEnd).toBe(1560);
    expect(timeline.ticks).toEqual([
      { minute: 720, label: '12:00' },
      { minute: 840, label: '14:00' },
      { minute: 960, label: '16:00' },
      { minute: 1080, label: '18:00' },
      { minute: 1200, label: '20:00' },
      { minute: 1320, label: '22:00' },
      { minute: 1440, label: '翌0:00' },
    ]);
    expect(timeline.commonBars).toEqual([]);
  });

  it('観戦者の時間帯も含め、両端を2時間単位で広げる', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host, spectator],
      blocks: [
        block(host, at(19), at(23)),
        block(spectator, at(10, 30), at(27, 30)),
      ],
    });

    expect(timeline.windowStart).toBe(600);
    expect(timeline.windowEnd).toBe(1680);
    expect(timeline.ticks.at(0)?.label).toBe('10:00');
    expect(timeline.ticks.at(-1)?.label).toBe('翌2:00');
  });

  it('表示範囲を当日0時から翌6時に収め、帯もその範囲で表示する', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host],
      blocks: [block(host, at(0), at(34))],
    });

    expect(timeline.windowStart).toBe(0);
    expect(timeline.windowEnd).toBe(1800);
    expect(timeline.lanes[0]?.bars).toEqual([
      {
        start: 0,
        end: 1800,
        left: 0,
        width: 100,
        label: 'みどり 0:00から翌6:00',
      },
    ]);
  });

  it('観戦者を除く必須参加者の共通部分を出し、行は参加者の順序を保つ', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [player, spectator, host],
      blocks: [
        block(host, at(19), at(23)),
        block(spectator, at(16), at(18)),
        block(player, at(20, 30), at(25)),
        block(player, at(12), at(19)),
      ],
    });

    expect(timeline.commonBars.map(({ label }) => label)).toEqual([
      '全員（必須） 20:30から23:00',
    ]);
    expect(timeline.lanes.map(({ member }) => member)).toEqual([
      player,
      spectator,
      host,
    ]);
    expect(timeline.lanes[0]?.bars.map(({ label }) => label)).toEqual([
      'あおい 12:00から19:00',
      'あおい 20:30から翌1:00',
    ]);
    expect(timeline.lanes[1]?.bars[0]?.label).toBe(
      'ひかり 観戦 16:00から18:00',
    );
    expect(timeline.lanes[2]?.bars[0]?.label).toBe('みどり 19:00から23:00');
    expect(timeline.lanes[2]?.bars[0]?.left).toBeCloseTo(50);
    expect(timeline.lanes[2]?.bars[0]?.width).toBeCloseTo((4 / 14) * 100);
  });

  it('連続する時間帯をひとつにまとめ、離れた共通部分をそれぞれ出す', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host, player],
      blocks: [
        block(host, at(18), at(20)),
        block(host, at(20), at(21)),
        block(host, at(22), at(26)),
        block(player, at(19), at(23)),
        block(player, at(23, 30), at(26)),
      ],
    });

    expect(timeline.commonBars.map(({ label }) => label)).toEqual([
      '全員（必須） 19:00から21:00',
      '全員（必須） 22:00から23:00',
      '全員（必須） 23:30から翌2:00',
    ]);
    expect(timeline.lanes[0]?.bars[1]?.label).toBe('みどり 22:00から翌2:00');
  });

  it('必須参加者の時間帯が境界で接するだけなら共通部分を空にする', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host, player],
      blocks: [block(host, at(19), at(21)), block(player, at(21), at(23))],
    });

    expect(timeline.commonBars).toEqual([]);
    expect(timeline.lanes.map(({ bars }) => bars.length)).toEqual([1, 1]);
  });

  it('必須参加者が未提出なら共通部分を空にする', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host, { ...player, hasSubmitted: false }],
      blocks: [block(host, at(19), at(26))],
    });

    expect(timeline.commonBars).toEqual([]);
    expect(timeline.lanes[1]?.bars).toEqual([]);
  });

  it('必須参加者にその日から始まる時間帯がなければ共通部分を空にする', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [host, player],
      blocks: [
        block(host, at(23), at(26)),
        block(player, at(-1), at(26)),
        block(player, at(24), at(26)),
      ],
    });

    expect(timeline.commonBars).toEqual([]);
    expect(timeline.lanes[1]?.bars).toEqual([]);
  });

  it('必須参加者がいなければ観戦者の行だけに帯を出す', () => {
    const timeline = buildDayTimeline({
      withdrawnMembers: [],
      date,
      members: [spectator],
      blocks: [block(spectator, at(19), at(26))],
    });

    expect(timeline.commonBars).toEqual([]);
    expect(timeline.lanes[0]?.bars[0]?.label).toBe(
      'ひかり 観戦 19:00から翌2:00',
    );
  });
});
