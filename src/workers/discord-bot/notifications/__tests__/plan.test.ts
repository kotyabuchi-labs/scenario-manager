import { describe, expect, it } from 'vitest';

import {
  planNewScenarioNotifications,
  planScheduleReminders,
  planUpcomingSessionNotifications,
} from '../plan';

import type {
  GuildRow,
  ParticipantRow,
  ScenarioRow,
  SessionRow,
  UserRow,
} from '../types';

const APP = 'https://app.example';

const guild = (overrides: Partial<GuildRow> = {}): GuildRow => ({
  guild_id: 'g1',
  notify_channel_id: 'c1',
  created_at: '2026-12-01T00:00:00Z',
  ...overrides,
});

const scenario = (overrides: Partial<ScenarioRow> = {}): ScenarioRow => ({
  scenario_id: 's1',
  name: 'テストシナリオ',
  author: '作者',
  description: '説明',
  created_at: '2026-12-09T00:00:00Z',
  ...overrides,
});

const session = (overrides: Partial<SessionRow> = {}): SessionRow => ({
  game_session_id: 'gs1',
  session_name: '卓A',
  session_phase: 'PREPARATION',
  schedule_phase: 'CONFIRMED',
  keeper_id: 'u-gm',
  ...overrides,
});

const member = (
  userId: string,
  overrides: Partial<ParticipantRow> = {},
): ParticipantRow => ({
  session_id: 'gs1',
  user_id: userId,
  participant_status: 'CONFIRMED',
  participant_type: 'PLAYER',
  ...overrides,
});

const users: UserRow[] = [
  { user_id: 'u-gm', discord_account_id: 'd-gm', discord_dm_enabled: true },
  { user_id: 'u-pl1', discord_account_id: 'd-pl1', discord_dm_enabled: true },
  { user_id: 'u-pl2', discord_account_id: 'd-pl2', discord_dm_enabled: true },
  {
    user_id: 'u-nodiscord',
    discord_account_id: null,
    discord_dm_enabled: true,
  },
  // Discord 連携済みだが DM 通知に同意していない人
  {
    user_id: 'u-optout',
    discord_account_id: 'd-optout',
    discord_dm_enabled: false,
  },
];

describe('planNewScenarioNotifications', () => {
  it('通知先を設定したサーバーへ新着シナリオを投稿する', () => {
    const jobs = planNewScenarioNotifications({
      scenarios: [scenario()],
      guilds: [guild()],
      appBaseUrl: APP,
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      key: 'scenario_new:s1:g1',
      target: { kind: 'channel', channelId: 'c1' },
      message: {
        embeds: [{ title: 'テストシナリオ', url: `${APP}/scenarios/s1` }],
        allowed_mentions: { parse: [] },
      },
    });
  });

  it('サーバー設定より前に登録されたシナリオは流さない', () => {
    const jobs = planNewScenarioNotifications({
      scenarios: [scenario({ created_at: '2026-11-30T23:59:59Z' })],
      guilds: [guild()],
      appBaseUrl: APP,
    });
    expect(jobs).toEqual([]);
  });

  it('通知先が未設定のサーバーには送らない', () => {
    const jobs = planNewScenarioNotifications({
      scenarios: [scenario()],
      guilds: [guild({ notify_channel_id: null })],
      appBaseUrl: APP,
    });
    expect(jobs).toEqual([]);
  });

  it('長い説明文は切り詰める', () => {
    const [job] = planNewScenarioNotifications({
      scenarios: [scenario({ description: 'あ'.repeat(500) })],
      guilds: [guild()],
      appBaseUrl: APP,
    });
    expect(job?.message.embeds?.[0]?.description?.length).toBe(200);
  });
});

describe('planUpcomingSessionNotifications', () => {
  const now = new Date('2026-12-19T01:00:00Z'); // 10:00 JST
  const block = (startAt: string) => ({
    game_schedule_time_block_id: 'b1',
    session_id: 'gs1',
    start_at: startAt,
  });
  const base = {
    now,
    sessions: [session()],
    participants: [
      member('u-gm', { participant_type: 'KEEPER' }),
      member('u-pl1'),
      member('u-spectator', { participant_type: 'SPECTATOR' }),
      member('u-pending', { participant_status: 'PENDING' }),
      member('u-nodiscord'),
      member('u-optout'),
    ],
    users,
    appBaseUrl: APP,
  };

  it('24時間以内なら前日通知を GM・PL に DM する（観戦・未確定・Discord 未連携・DM 未同意は除く）', () => {
    const jobs = planUpcomingSessionNotifications({
      ...base,
      blocks: [block('2026-12-19T11:00:00Z')],
    });
    expect(jobs.map((j) => j.key)).toEqual([
      'session_upcoming:b1:day:u-gm',
      'session_upcoming:b1:day:u-pl1',
    ]);
    expect(jobs[0]?.target).toEqual({ kind: 'dm', discordUserId: 'd-gm' });
    expect(jobs[0]?.message.content).toContain('12/19(土) 20:00');
  });

  it('1時間以内なら「まもなく」通知にする', () => {
    const jobs = planUpcomingSessionNotifications({
      ...base,
      blocks: [block('2026-12-19T01:30:00Z')],
    });
    expect(jobs[0]?.key).toBe('session_upcoming:b1:hour:u-gm');
    expect(jobs[0]?.message.content).toContain('まもなく');
  });

  it('開始済み・24時間より先・中止・日程未確定は通知しない', () => {
    expect(
      planUpcomingSessionNotifications({
        ...base,
        blocks: [block('2026-12-19T00:59:00Z'), block('2026-12-20T01:00:01Z')],
      }),
    ).toEqual([]);
    expect(
      planUpcomingSessionNotifications({
        ...base,
        sessions: [session({ session_phase: 'CANCELLED' })],
        blocks: [block('2026-12-19T11:00:00Z')],
      }),
    ).toEqual([]);
    expect(
      planUpcomingSessionNotifications({
        ...base,
        sessions: [session({ schedule_phase: 'ADJUSTING' })],
        blocks: [block('2026-12-19T11:00:00Z')],
      }),
    ).toEqual([]);
  });
});

describe('planScheduleReminders', () => {
  const at20Jst = new Date('2026-12-09T11:05:00Z');
  const adjusting = session({ schedule_phase: 'ADJUSTING' });
  const participants = [
    member('u-gm', { participant_type: 'KEEPER' }),
    member('u-pl1'),
    member('u-pl2'),
  ];

  it('スケジュール未提出の参加メンバーにだけ提出リマインドを送る', () => {
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [adjusting],
      participants,
      availabilities: [
        { session_id: 'gs1', user_id: 'u-gm' },
        { session_id: 'gs1', user_id: 'u-pl1' },
      ],
      users,
      appBaseUrl: APP,
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      key: 'availability_reminder:gs1:u-pl2:2026-12-09',
      target: { kind: 'dm', discordUserId: 'd-pl2' },
    });
    expect(jobs[0]?.message.content).toContain('スケジュール');
  });

  it('全員提出済みなら GM に日程確定のリマインドを送る', () => {
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [adjusting],
      participants,
      availabilities: participants.map((p) => ({
        session_id: 'gs1',
        user_id: p.user_id,
      })),
      users,
      appBaseUrl: APP,
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      key: 'confirm_reminder:gs1:u-gm:2026-12-09',
      target: { kind: 'dm', discordUserId: 'd-gm' },
    });
    expect(jobs[0]?.message.content).toContain('日程を確定');
  });

  it('DM 通知に同意していない人には提出リマインドを送らない', () => {
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [adjusting],
      participants: [...participants, member('u-optout')],
      availabilities: [
        { session_id: 'gs1', user_id: 'u-gm' },
        { session_id: 'gs1', user_id: 'u-pl1' },
        { session_id: 'gs1', user_id: 'u-pl2' },
      ],
      users,
      appBaseUrl: APP,
    });
    expect(jobs).toEqual([]);
  });

  it('GM が DM 通知に同意していなければ日程確定のリマインドを送らない', () => {
    const optoutGm = [
      member('u-optout', { participant_type: 'KEEPER' }),
      member('u-pl1'),
    ];
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [
        session({ schedule_phase: 'ADJUSTING', keeper_id: 'u-optout' }),
      ],
      participants: optoutGm,
      availabilities: optoutGm.map((p) => ({
        session_id: 'gs1',
        user_id: p.user_id,
      })),
      users,
      appBaseUrl: APP,
    });
    expect(jobs).toEqual([]);
  });

  it('20時台以外は送らない', () => {
    expect(
      planScheduleReminders({
        now: new Date('2026-12-09T12:00:00Z'), // 21:00 JST
        sessions: [adjusting],
        participants,
        availabilities: [],
        users,
        appBaseUrl: APP,
      }),
    ).toEqual([]);
  });

  it('確定済みの参加者がいなければ送らない', () => {
    expect(
      planScheduleReminders({
        now: at20Jst,
        sessions: [adjusting],
        participants: [],
        availabilities: [],
        users,
        appBaseUrl: APP,
      }),
    ).toEqual([]);
  });
});
