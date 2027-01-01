import { ButtonStyle, ComponentType } from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import {
  planNewScenarioNotifications,
  planReminderDms,
  planScheduleReminders,
  planUpcomingSessionReminders,
} from '../plan';

import type {
  AvailabilityRow,
  DmKind,
  GuildRow,
  NotificationJob,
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
  scenario: { name: '深海の図書館' },
  keeper: { nickname: 'みなと' },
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

const dmUser = (userId: string, discordAccountId: string): UserRow => ({
  user_id: userId,
  discord_account_id: discordAccountId,
  discord_dm_enabled: true,
  notification_opt_outs: [],
});

type Message = NotificationJob['message'];

/** 枠（Embed）に並ぶ項目を、名前から中身を引ける形にする */
const fieldsOf = ({ embeds }: Message) =>
  Object.fromEntries(
    embeds?.[0]?.fields?.map(({ name, value }) => [name, value]) ?? [],
  );

/** リンクのボタンの並び */
const linkButton = (label: string, url: string) => [
  {
    type: ComponentType.ActionRow,
    components: [
      { type: ComponentType.Button, style: ButtonStyle.Link, label, url },
    ],
  },
];

const users: UserRow[] = [
  {
    user_id: 'u-gm',
    discord_account_id: 'd-gm',
    discord_dm_enabled: true,
    notification_opt_outs: [],
  },
  {
    user_id: 'u-pl1',
    discord_account_id: 'd-pl1',
    discord_dm_enabled: true,
    notification_opt_outs: [],
  },
  {
    user_id: 'u-pl2',
    discord_account_id: 'd-pl2',
    discord_dm_enabled: true,
    notification_opt_outs: [],
  },
  {
    user_id: 'u-nodiscord',
    discord_account_id: null,
    discord_dm_enabled: true,
    notification_opt_outs: [],
  },
  // Discord 連携済みだが DM 通知に同意していない人
  {
    user_id: 'u-optout',
    discord_account_id: 'd-optout',
    discord_dm_enabled: false,
    notification_opt_outs: [],
  },
];

/** DM は受け取るが、1つの種類だけを受け取らない人 */
const optedOut = (userId: string, kind: DmKind): UserRow => ({
  ...dmUser(userId, `d-${userId}`),
  notification_opt_outs: [{ kind }],
});

type DmSettings = { users: UserRow[]; appBaseUrl: string };
const planUpcomingDms = ({
  users,
  appBaseUrl,
  ...rows
}: Parameters<typeof planUpcomingSessionReminders>[0] & DmSettings) =>
  planReminderDms({
    reminders: planUpcomingSessionReminders(rows),
    users,
    appBaseUrl,
  });
const planScheduleDms = ({
  users,
  appBaseUrl,
  ...rows
}: Parameters<typeof planScheduleReminders>[0] & DmSettings) =>
  planReminderDms({
    reminders: planScheduleReminders(rows),
    users,
    appBaseUrl,
  });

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

describe('開始が近いことを知らせる DM', () => {
  const now = new Date('2026-12-19T01:00:00Z'); // 10:00 JST
  const block = (startAt: string) => ({
    game_schedule_time_block_id: 'b1',
    session_id: 'gs1',
    start_at: startAt,
    end_at: new Date(Date.parse(startAt) + 3 * 60 * 60 * 1000).toISOString(),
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
    users: [
      ...users,
      dmUser('u-spectator', 'd-spectator'),
      dmUser('u-pending', 'd-pending'),
    ],
    appBaseUrl: APP,
  };

  it(
    '開始の24時間以内と1時間以内に、観戦者を含む確定した参加者へ DM で知らせる（未確定・Discord 未連携・DM 未同意は除く）',
    { meta: { criteria: ['sessions.schedule.confirm.start-notice'] } },
    () => {
      const recipients = ['d-gm', 'd-pl1', 'd-spectator'];
      const notify = (startAt: string) =>
        planUpcomingDms({ ...base, blocks: [block(startAt)] });

      const day = notify('2026-12-19T11:00:00Z');
      expect(day.map(({ key }) => key)).toEqual([
        'session_upcoming:b1:day:u-gm',
        'session_upcoming:b1:day:u-pl1',
        'session_upcoming:b1:day:u-spectator',
      ]);
      const hour = notify('2026-12-19T01:30:00Z');
      expect(hour.map(({ key }) => key)).toEqual([
        'session_upcoming:b1:hour:u-gm',
        'session_upcoming:b1:hour:u-pl1',
        'session_upcoming:b1:hour:u-spectator',
      ]);
      for (const [jobs, startsAt] of [
        [day, '12/19(土) 20:00'],
        [hour, '12/19(土) 10:30'],
      ] as const) {
        expect(jobs.map(({ target }) => target)).toEqual(
          recipients.map((discordUserId) => ({ kind: 'dm', discordUserId })),
        );
        for (const { message } of jobs) {
          expect(fieldsOf(message).日時).toContain(startsAt);
          expect(message.embeds?.[0]?.url).toBe(`${APP}/sessions/gs1`);
        }
      }
      expect(hour[0]?.message.content).toContain('まもなく');
    },
  );

  it(
    '開始の知らせを前日と1時間前のどちらかだけオフにした人には、もう片方だけを送り、ほかの人には両方を送る',
    { meta: { criteria: ['settings.dm.kind-delivery'] } },
    () => {
      const recipientsWithout = (kind: DmKind, startAt: string) =>
        planUpcomingDms({
          ...base,
          participants: [member('u-pl1'), member('u-pl2')],
          users: [optedOut('u-pl1', kind), dmUser('u-pl2', 'd-pl2')],
          blocks: [block(startAt)],
        }).map(({ key }) => key);
      const DAY = '2026-12-19T11:00:00Z';
      const HOUR = '2026-12-19T01:30:00Z';

      expect(recipientsWithout('SESSION_DAY_BEFORE', DAY)).toEqual([
        'session_upcoming:b1:day:u-pl2',
      ]);
      expect(recipientsWithout('SESSION_DAY_BEFORE', HOUR)).toEqual([
        'session_upcoming:b1:hour:u-pl1',
        'session_upcoming:b1:hour:u-pl2',
      ]);
      expect(recipientsWithout('SESSION_HOUR_BEFORE', DAY)).toEqual([
        'session_upcoming:b1:day:u-pl1',
        'session_upcoming:b1:day:u-pl2',
      ]);
      expect(recipientsWithout('SESSION_HOUR_BEFORE', HOUR)).toEqual([
        'session_upcoming:b1:hour:u-pl2',
      ]);
    },
  );

  it('開始済み・24時間より先・中止・日程未確定は通知しない', () => {
    expect(
      planUpcomingDms({
        ...base,
        blocks: [block('2026-12-19T00:59:00Z'), block('2026-12-20T01:00:01Z')],
      }),
    ).toEqual([]);
    expect(
      planUpcomingDms({
        ...base,
        sessions: [session({ session_phase: 'CANCELLED' })],
        blocks: [block('2026-12-19T11:00:00Z')],
      }),
    ).toEqual([]);
    expect(
      planUpcomingDms({
        ...base,
        sessions: [session({ schedule_phase: 'ADJUSTING' })],
        blocks: [block('2026-12-19T11:00:00Z')],
      }),
    ).toEqual([]);
  });
});

describe('スケジュールの DM', () => {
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

  it(
    'スケジュールが未提出の確定した参加者に、観戦者も含めて提出の催促を送る',
    { meta: { criteria: ['sessions.schedule.submit.reminder'] } },
    () => {
      const remind = (now: Date) =>
        planScheduleDms({
          now,
          sessions: [adjusting],
          participants: [
            ...participants,
            member('u-spectator', { participant_type: 'SPECTATOR' }),
            member('u-pending', { participant_status: 'PENDING' }),
          ],
          availabilities: [submitted('u-gm'), submitted('u-pl1')],
          users: [
            ...users,
            dmUser('u-spectator', 'd-spectator'),
            dmUser('u-pending', 'd-pending'),
          ],
          appBaseUrl: APP,
        });
      const jobs = remind(at20Jst);
      expect(jobs.map(({ key, target }) => [key, target])).toEqual([
        [
          'availability_reminder:gs1:u-pl2:2026-12-09',
          { kind: 'dm', discordUserId: 'd-pl2' },
        ],
        [
          'availability_reminder:gs1:u-spectator:2026-12-09',
          { kind: 'dm', discordUserId: 'd-spectator' },
        ],
      ]);
      for (const { message } of jobs)
        expect(message.content).toContain(
          '「卓A」のスケジュールがまだ提出されていません',
        );
      // 20時台のほかの時刻には送らない
      expect(remind(new Date(at20Jst.getTime() - 60 * 60 * 1000))).toEqual([]);
    },
  );

  it(
    '提出の催促だけ・日程の確定待ちだけをオフにした人には、その種類だけを送らない',
    { meta: { criteria: ['settings.dm.kind-delivery'] } },
    () => {
      const keysWithout = (kind: DmKind) =>
        planScheduleDms({
          now: at20Jst,
          sessions: [adjusting],
          participants: [
            ...participants,
            member('u-spectator', { participant_type: 'SPECTATOR' }),
          ],
          availabilities: participants.map((p) => submitted(p.user_id)),
          users: [optedOut('u-gm', kind), optedOut('u-spectator', kind)],
          appBaseUrl: APP,
        }).map(({ key }) => key);

      expect(keysWithout('SCHEDULE_NOT_SUBMITTED')).toEqual([
        'confirm_reminder:gs1:u-gm:2026-12-09',
      ]);
      expect(keysWithout('DATE_NOT_CONFIRMED')).toEqual([
        'availability_reminder:gs1:u-spectator:2026-12-09',
      ]);
    },
  );

  it('観戦者だけが未提出なら、観戦者への催促と、主催者への揃った知らせの両方を送る', () => {
    const jobs = planScheduleDms({
      now: at20Jst,
      sessions: [adjusting],
      participants: [
        ...participants,
        member('u-spectator', { participant_type: 'SPECTATOR' }),
      ],
      availabilities: participants.map((p) => submitted(p.user_id)),
      users: [...users, dmUser('u-spectator', 'd-spectator')],
      appBaseUrl: APP,
    });
    expect(jobs.map(({ key }) => key)).toEqual([
      'availability_reminder:gs1:u-spectator:2026-12-09',
      'confirm_reminder:gs1:u-gm:2026-12-09',
    ]);
  });

  it('観戦者のほかに確定した参加者がいなければ、揃った知らせは送らない', () => {
    const jobs = planScheduleDms({
      now: at20Jst,
      sessions: [adjusting],
      participants: [member('u-pl1', { participant_type: 'SPECTATOR' })],
      availabilities: [submitted('u-pl1')],
      users,
      appBaseUrl: APP,
    });
    expect(jobs).toEqual([]);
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
        planScheduleDms({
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
    const jobs = planScheduleDms({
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
      planScheduleDms({
        now: at20Jst,
        sessions: [rescheduled],
        participants: [...participants, ...others],
        availabilities,
        users: [...users, dmUser('u-spectator', 'd-spectator')],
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
        // 観戦者も同じ
        expect(
          keysOf(
            [
              ...participants.map((p) => submitted(p.user_id, UPCOMING)),
              submitted('u-spectator'),
            ],
            [member('u-spectator', { participant_type: 'SPECTATOR' })],
          ),
        ).toEqual([
          'availability_reminder:gs1:u-spectator:2026-12-09',
          'confirm_reminder:gs1:u-gm:2026-12-09',
        ]);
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
      const jobs = planScheduleDms({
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
      const jobs = planScheduleDms({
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
      planScheduleDms({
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
      planScheduleDms({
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

describe('DM の中身', () => {
  const now = new Date('2026-12-19T01:00:00Z');
  const START = '2026-12-19T11:00:00Z'; // 12/19(土) 20:00 JST
  const startMessage = (
    overrides: Partial<SessionRow> = {},
    endAt = '2026-12-19T14:30:00Z',
  ) => {
    const [job] = planUpcomingDms({
      now,
      blocks: [
        {
          game_schedule_time_block_id: 'b1',
          session_id: 'gs1',
          start_at: START,
          end_at: endAt,
        },
      ],
      sessions: [session(overrides)],
      participants: [member('u-pl1')],
      users,
      appBaseUrl: APP,
    });
    if (isNil(job)) throw new Error('DM がありません');
    return job.message;
  };
  /** 観戦者1人を含む4人の卓で、submitters が提出したときの DM */
  const reminders = (submitters: string[]) =>
    planScheduleDms({
      now: new Date('2026-12-09T11:05:00Z'),
      sessions: [session({ schedule_phase: 'ADJUSTING' })],
      participants: [
        member('u-gm', { participant_type: 'KEEPER' }),
        member('u-pl1'),
        member('u-pl2'),
        member('u-spectator', { participant_type: 'SPECTATOR' }),
      ],
      availabilities: submitters.map((user_id) => ({
        session_id: 'gs1',
        user_id,
        end_at: '2026-12-20T09:00:00Z',
      })),
      users,
      appBaseUrl: APP,
    }).map(({ message }) => message);

  it(
    '開始の知らせには、日程・残り時間・シナリオ・GM と、セッション詳細へのボタンが付く',
    { meta: { criteria: ['sessions.schedule.dm.start-details'] } },
    () => {
      const message = startMessage();
      expect(message.content).toBe('「卓A」の開始が近づいています。');
      expect(message.embeds?.[0]).toMatchObject({
        title: '卓A',
        url: `${APP}/sessions/gs1`,
      });
      expect(fieldsOf(message)).toEqual({
        日時: `12/19(土) 20:00〜23:30 <t:${Date.parse(START) / 1000}:R>`,
        シナリオ: '深海の図書館',
        GM: 'みなと',
      });
      expect(message.components).toEqual(
        linkButton('セッションを見る', `${APP}/sessions/gs1`),
      );
      expect(message.allowed_mentions).toEqual({ parse: [] });
    },
  );

  it('終了が0時なら 24:00、日をまたぐなら終了の日付も出す', () => {
    expect(fieldsOf(startMessage({}, '2026-12-19T15:00:00Z')).日時).toMatch(
      /^12\/19\(土\) 20:00〜24:00 </,
    );
    expect(fieldsOf(startMessage({}, '2026-12-19T17:00:00Z')).日時).toMatch(
      /^12\/19\(土\) 20:00〜12\/20\(日\) 02:00 </,
    );
    // 2日後の0時は、当日の24:00ではない
    expect(fieldsOf(startMessage({}, '2026-12-20T15:00:00Z')).日時).toMatch(
      /^12\/19\(土\) 20:00〜12\/21\(月\) 00:00 </,
    );
  });

  it(
    '提出の催促には、観戦者を含む提出の人数・シナリオ・GM と、提出画面へのボタンが付く',
    { meta: { criteria: ['sessions.schedule.dm.submit-details'] } },
    () => {
      // 参加を取り消した人などの提出は、人数に数えない
      const [message] = reminders(['u-gm', 'u-pl1', 'u-spectator', 'u-left']);
      if (isNil(message)) throw new Error('DM がありません');
      expect(message.embeds?.[0]).toMatchObject({
        title: '卓A',
        url: `${APP}/sessions/gs1`,
      });
      expect(fieldsOf(message)).toEqual({
        提出状況: '4人中3人が提出済み',
        シナリオ: '深海の図書館',
        GM: 'みなと',
      });
      expect(message.components).toEqual(
        linkButton(
          'スケジュールを提出',
          `${APP}/sessions/gs1/schedule/availability`,
        ),
      );
    },
  );

  it(
    '揃った知らせには、観戦者を除く人数・シナリオ・GM と、確定画面へのボタンが付く',
    { meta: { criteria: ['sessions.schedule.dm.ready-details'] } },
    () => {
      const [message] = reminders(['u-gm', 'u-pl1', 'u-pl2']);
      if (isNil(message)) throw new Error('DM がありません');
      expect(message.content).toBe('「卓A」の全員のスケジュールが揃いました。');
      expect(message.embeds?.[0]).toMatchObject({
        title: '卓A',
        url: `${APP}/sessions/gs1`,
      });
      expect(fieldsOf(message)).toEqual({
        提出状況: '3人全員が提出済み',
        シナリオ: '深海の図書館',
        GM: 'みなと',
      });
      expect(message.components).toEqual(
        linkButton('日程を確定', `${APP}/sessions/gs1/schedule/confirm`),
      );
    },
  );

  it(
    'シナリオが無ければ項目を出さず、GM がいなければ「未定」と出す',
    { meta: { criteria: ['sessions.schedule.dm.unset'] } },
    () => {
      const fields = fieldsOf(startMessage({ scenario: null, keeper: null }));
      expect(fields).not.toHaveProperty('シナリオ');
      expect(fields).toHaveProperty('GM', '未定');
    },
  );

  it(
    '名前に入った装飾やリンクの記号は、文字のまま表示されるようにする',
    { meta: { criteria: ['sessions.schedule.dm.plain-names'] } },
    () => {
      const message = startMessage({
        session_name: '**卓** [A](https://evil.example)',
        scenario: { name: '# 夜_の_館' },
        keeper: { nickname: '~~みなと~~ <@1>' },
      });
      const name = '\\*\\*卓\\*\\* \\[A\\]\\(https\\://evil.example\\)';
      expect(message.content).toBe(`「${name}」の開始が近づいています。`);
      expect(message.embeds?.[0]?.title).toBe(name);
      expect(fieldsOf(message)).toMatchObject({
        シナリオ: '\\# 夜\\_の\\_館',
        GM: '\\~\\~みなと\\~\\~ \\<@1\\>',
      });
    },
  );
});
