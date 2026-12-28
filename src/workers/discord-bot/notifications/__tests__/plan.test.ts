import { describe, expect, it } from 'vitest';

import {
  planNewScenarioNotifications,
  planScheduleReminders,
  planUpcomingSessionNotifications,
} from '../plan';

import type {
  AvailabilityRow,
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
  manager_ids: ['u-gm'],
  rescheduled_at: null,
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

  /** 提出した時間帯。既定は、この日の催促の時点でもう過ぎているもの */
  const submitted = (
    userId: string,
    endAt = '2026-12-05T09:00:00Z',
  ): AvailabilityRow => ({ session_id: 'gs1', user_id: userId, end_at: endAt });

  it('スケジュール未提出の参加メンバーにだけ提出リマインドを送る', () => {
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [adjusting],
      participants,
      availabilities: [submitted('u-gm'), submitted('u-pl1')],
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

  it(
    '観戦者を除く全員が提出済みなら、GM と作成者のそれぞれに、GM が未定なら作成者に、日程確定のリマインドを送る',
    {
      meta: { criteria: ['sessions.schedule.confirm.ready-reminder-required'] },
    },
    () => {
      const recipientsOf = (
        managerIds: SessionRow['manager_ids'],
        {
          submissions = participants.map((p) => submitted(p.user_id)),
          others = [],
          schedulePhase = 'ADJUSTING',
        }: {
          submissions?: AvailabilityRow[];
          others?: ParticipantRow[];
          schedulePhase?: SessionRow['schedule_phase'];
        } = {},
      ) =>
        planScheduleReminders({
          now: at20Jst,
          sessions: [
            session({ schedule_phase: schedulePhase, manager_ids: managerIds }),
          ],
          participants: [...participants, ...others],
          availabilities: submissions,
          users,
          appBaseUrl: APP,
        })
          .filter(({ message }) => message.content?.includes('揃いました'))
          .map(({ target }) => target);
      const dm = (discordUserId: string) => ({ kind: 'dm', discordUserId });

      const keeperAndCreator = ['u-gm', 'u-pl1'];
      expect(recipientsOf(keeperAndCreator)).toEqual([dm('d-gm'), dm('d-pl1')]);
      expect(recipientsOf(['u-pl1'])).toEqual([dm('d-pl1')]);
      expect(
        recipientsOf(keeperAndCreator, { submissions: [submitted('u-gm')] }),
      ).toEqual([]);

      // 確定していない人と観戦者の未提出は、揃ったかどうかに数えない
      for (const overrides of [
        { participant_status: 'PENDING' },
        { participant_status: 'WITHDRAWN' },
        { participant_type: 'SPECTATOR' },
      ] as const) {
        expect(
          recipientsOf(keeperAndCreator, {
            others: [member('u-other', overrides)],
          }),
          JSON.stringify(overrides),
        ).toEqual([dm('d-gm'), dm('d-pl1')]);
      }
      expect(
        recipientsOf(keeperAndCreator, { schedulePhase: 'CONFIRMED' }),
      ).toEqual([]);
    },
  );

  it('全員提出済みで GM が作成者なら、日程確定のリマインドを1通だけ送る', () => {
    const jobs = planScheduleReminders({
      now: at20Jst,
      sessions: [adjusting],
      participants,
      availabilities: participants.map((p) => submitted(p.user_id)),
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

  describe('再調整中', () => {
    const rescheduled = session({
      schedule_phase: 'ADJUSTING',
      rescheduled_at: '2026-12-08T00:00:00Z',
    });
    // 催促の時点の直前に終わった時間帯と、まだ終わっていない時間帯
    const JUST_ENDED = at20Jst.toISOString();
    const UPCOMING = '2026-12-09T11:30:00Z';
    const keysOf = (
      availabilities: AvailabilityRow[],
      others: ParticipantRow[] = [],
    ) =>
      planScheduleReminders({
        now: at20Jst,
        sessions: [rescheduled],
        participants: [...participants, ...others],
        availabilities,
        users,
        appBaseUrl: APP,
      }).map(({ key }) => key);

    it(
      '提出した時間帯がすべて過ぎている人に、未提出の人と同じ催促を送る',
      { meta: { criteria: ['sessions.schedule.reschedule.reminder-missing'] } },
      () => {
        expect(
          keysOf([
            submitted('u-gm', UPCOMING),
            submitted('u-pl1'),
            submitted('u-pl1', UPCOMING),
            submitted('u-pl2'),
            submitted('u-pl2', JUST_ENDED),
          ]),
        ).toEqual(['availability_reminder:gs1:u-pl2:2026-12-09']);
      },
    );

    it(
      '観戦者を除く全員がこれからの時間帯を提出しているときだけ、GM に揃ったことを知らせる',
      {
        meta: {
          criteria: ['sessions.schedule.reschedule.reminder-ready-required'],
        },
      },
      () => {
        const ready = participants.map((p) => submitted(p.user_id, UPCOMING));
        expect(keysOf(ready)).toEqual(['confirm_reminder:gs1:u-gm:2026-12-09']);
        // 観戦者は、出した時間帯が過ぎていても待たない
        expect(
          keysOf(
            [...ready, submitted('u-other')],
            [member('u-other', { participant_type: 'SPECTATOR' })],
          ),
        ).toEqual(['confirm_reminder:gs1:u-gm:2026-12-09']);
        expect(keysOf([...ready.slice(1), submitted('u-gm')])).toEqual([
          'availability_reminder:gs1:u-gm:2026-12-09',
        ]);
      },
    );
  });

  it(
    'DM 通知に同意していない人には提出リマインドを送らない',
    { meta: { criteria: ['auth.dm.delivery-opt-in'] } },
    () => {
      const jobs = planScheduleReminders({
        now: at20Jst,
        sessions: [adjusting],
        participants: [...participants, member('u-optout')],
        availabilities: [
          submitted('u-gm'),
          submitted('u-pl1'),
          submitted('u-pl2'),
        ],
        users,
        appBaseUrl: APP,
      });
      expect(jobs).toEqual([]);
    },
  );

  it(
    'GM が DM 通知に同意していなければ日程確定のリマインドを送らない',
    { meta: { criteria: ['auth.dm.delivery-opt-in'] } },
    () => {
      const optoutGm = [
        member('u-optout', { participant_type: 'KEEPER' }),
        member('u-pl1'),
      ];
      const jobs = planScheduleReminders({
        now: at20Jst,
        sessions: [
          session({
            schedule_phase: 'ADJUSTING',
            manager_ids: ['u-optout'],
          }),
        ],
        participants: optoutGm,
        availabilities: optoutGm.map((p) => submitted(p.user_id)),
        users,
        appBaseUrl: APP,
      });
      expect(jobs).toEqual([]);
    },
  );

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
