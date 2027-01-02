import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DiscordApiError,
  MessageNotSentError,
  sendChannelMessage,
  sendDirectMessage,
} from '../../discordApi';
import { enqueueReminders } from '../../push/repository';
import {
  claimNotifications,
  fetchAdjustingSessions,
  fetchAvailabilities,
  fetchConfirmedParticipants,
  fetchNotifyGuilds,
  fetchRecentScenarios,
  fetchSentKeys,
  fetchSessionsByIds,
  fetchUpcomingScheduleBlocks,
  fetchUsersByIds,
  recordDelivered,
  releaseNotifications,
} from '../repository';
import { runNotifications } from '../run';

import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';

vi.mock('../repository', () => ({
  claimNotifications: vi.fn(),
  fetchAdjustingSessions: vi.fn(),
  fetchAvailabilities: vi.fn(),
  fetchConfirmedParticipants: vi.fn(),
  fetchNotifyGuilds: vi.fn(),
  fetchRecentScenarios: vi.fn(),
  fetchSentKeys: vi.fn(),
  fetchSessionsByIds: vi.fn(),
  fetchUpcomingScheduleBlocks: vi.fn(),
  fetchUsersByIds: vi.fn(),
  recordDelivered: vi.fn(),
  releaseNotifications: vi.fn(),
}));
vi.mock('../../push/repository', () => ({ enqueueReminders: vi.fn() }));
vi.mock('../../discordApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../discordApi')>()),
  sendChannelMessage: vi.fn(),
  sendDirectMessage: vi.fn(),
}));

const env = { APP_BASE_URL: 'https://app.example' } as DiscordBotEnv;
/** 20:00 JST（スケジュールの提出を頼む時間帯） */
const now = new Date('2026-12-09T11:00:00Z');
const nextRun = new Date('2026-12-09T11:10:00Z');
const dbDown = () => err(new Error('db down'));

/** DB の送信記録の代わり */
let log: Map<string, boolean>;

/** 送った先（チャンネルか人）を順に返す */
const sentTo = () => [
  ...vi.mocked(sendDirectMessage).mock.calls.map((call) => call[1]),
  ...vi.mocked(sendChannelMessage).mock.calls.map((call) => call[1]),
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(enqueueReminders).mockResolvedValue(ok(undefined));
  log = new Map();
  vi.mocked(fetchSentKeys).mockImplementation(async (_env, keys) =>
    ok(new Set(keys.filter((key) => log.has(key)))),
  );
  vi.mocked(claimNotifications).mockImplementation(async (_env, keys) => {
    const claimed = keys.filter((key) => !log.has(key));
    for (const key of claimed) log.set(key, false);
    return ok(new Set(claimed));
  });
  vi.mocked(recordDelivered).mockImplementation(async (_env, keys) => {
    for (const key of keys) log.set(key, true);
    return ok(undefined);
  });
  vi.mocked(releaseNotifications).mockImplementation(async (_env, keys) => {
    for (const key of keys) log.delete(key);
    return ok(undefined);
  });
  vi.mocked(sendChannelMessage).mockResolvedValue(ok(undefined));
  vi.mocked(sendDirectMessage).mockResolvedValue(ok(undefined));

  // 新着シナリオ1件（チャンネル）、30分後に始まる卓（u1）、日程を調整中の卓（u2 が未提出）
  vi.mocked(fetchNotifyGuilds).mockResolvedValue(
    ok([
      {
        guild_id: 'g1',
        notify_channel_id: 'channel-1',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]),
  );
  vi.mocked(fetchRecentScenarios).mockResolvedValue(
    ok([
      {
        scenario_id: 's1',
        name: 'シナリオ1',
        author: null,
        description: null,
        created_at: '2026-12-09T10:00:00Z',
      },
    ]),
  );
  vi.mocked(fetchUpcomingScheduleBlocks).mockResolvedValue(
    ok([
      {
        game_schedule_time_block_id: 'b1',
        session_id: 'soon',
        start_at: '2026-12-09T11:30:00Z',
        end_at: '2026-12-09T14:00:00Z',
      },
    ]),
  );
  vi.mocked(fetchSessionsByIds).mockResolvedValue(
    ok([
      {
        game_session_id: 'soon',
        session_name: 'もうすぐ始まる卓',
        session_phase: 'PREPARATION',
        schedule_phase: 'CONFIRMED',
        manager_ids: ['u-creator'],
        rescheduled_at: null,
        scenario: null,
        keeper: null,
      },
    ]),
  );
  vi.mocked(fetchAdjustingSessions).mockResolvedValue(
    ok([
      {
        game_session_id: 'adjusting',
        session_name: '日程を調整中の卓',
        session_phase: 'RECRUITING',
        schedule_phase: 'ADJUSTING',
        manager_ids: ['u-creator'],
        rescheduled_at: null,
        scenario: null,
        keeper: null,
      },
    ]),
  );
  vi.mocked(fetchConfirmedParticipants).mockResolvedValue(
    ok([
      {
        session_id: 'soon',
        user_id: 'u1',
        participant_status: 'CONFIRMED',
        participant_type: 'PLAYER',
      },
      {
        session_id: 'adjusting',
        user_id: 'u2',
        participant_status: 'CONFIRMED',
        participant_type: 'PLAYER',
      },
    ]),
  );
  vi.mocked(fetchAvailabilities).mockResolvedValue(ok([]));
  vi.mocked(fetchUsersByIds).mockResolvedValue(
    ok([
      {
        user_id: 'u1',
        discord_account_id: 'starts-soon',
        discord_dm_enabled: true,
        notification_opt_outs: [],
      },
      {
        user_id: 'u2',
        discord_account_id: 'not-submitted',
        discord_dm_enabled: true,
        notification_opt_outs: [],
      },
    ]),
  );
});

describe('通知の送信', () => {
  it(
    '判定に必要な情報を取得できなければ、その情報を使う通知だけを送らない',
    { meta: { criteria: ['discord.error.notification-prerequisite'] } },
    async () => {
      await runNotifications(env, now);
      expect(sentTo()).toEqual(['starts-soon', 'not-submitted', 'channel-1']);

      for (const [fail, expected] of [
        [
          () => vi.mocked(fetchNotifyGuilds).mockResolvedValueOnce(dbDown()),
          ['starts-soon', 'not-submitted'],
        ],
        [
          () => vi.mocked(fetchRecentScenarios).mockResolvedValueOnce(dbDown()),
          ['starts-soon', 'not-submitted'],
        ],
        [
          () =>
            vi
              .mocked(fetchUpcomingScheduleBlocks)
              .mockResolvedValueOnce(dbDown()),
          ['not-submitted', 'channel-1'],
        ],
        [
          () => vi.mocked(fetchSessionsByIds).mockResolvedValueOnce(dbDown()),
          ['not-submitted', 'channel-1'],
        ],
        [
          () =>
            vi.mocked(fetchAdjustingSessions).mockResolvedValueOnce(dbDown()),
          ['starts-soon', 'channel-1'],
        ],
        [
          () =>
            vi
              .mocked(fetchConfirmedParticipants)
              .mockResolvedValueOnce(dbDown()),
          ['channel-1'],
        ],
        [
          () => vi.mocked(fetchAvailabilities).mockResolvedValueOnce(dbDown()),
          ['starts-soon', 'channel-1'],
        ],
        [
          () => vi.mocked(fetchUsersByIds).mockResolvedValueOnce(dbDown()),
          ['channel-1'],
        ],
        [() => vi.mocked(fetchSentKeys).mockResolvedValueOnce(dbDown()), []],
        [
          () => vi.mocked(claimNotifications).mockResolvedValueOnce(dbDown()),
          [],
        ],
      ] as const) {
        log.clear();
        vi.mocked(sendDirectMessage).mockClear();
        vi.mocked(sendChannelMessage).mockClear();
        fail();

        await runNotifications(env, now);
        expect(sentTo()).toEqual(expected);
      }
    },
  );

  it(
    '送ったあとに記録を保存できなくても、次の回で同じ通知を送らない',
    { meta: { criteria: ['discord.error.delivery-record'] } },
    async () => {
      vi.mocked(recordDelivered).mockResolvedValue(dbDown());

      await runNotifications(env, now);
      expect(sentTo()).toHaveLength(3);

      await runNotifications(env, nextRun);
      expect(sentTo()).toHaveLength(3);
      expect([...log.values()]).toEqual([false, false, false]);
    },
  );

  it(
    '一時的な失敗と確認できた通知だけを次の回で送り直す',
    { meta: { criteria: ['discord.error.delivery-retry'] } },
    async () => {
      vi.mocked(sendChannelMessage).mockResolvedValue(ok(undefined));
      for (const [error, isRetried] of [
        [new DiscordApiError(429, 'rate limited'), true],
        [new DiscordApiError(503, 'unavailable'), true],
        [new MessageNotSentError(new Error('timeout')), true],
        // 受信者が DM を拒否している
        [new DiscordApiError(403, '{"code":50007}'), false],
        // 投稿の応答が届かず、届いたか分からない
        [new Error('timeout'), false],
      ] as const) {
        log.clear();
        vi.mocked(sendDirectMessage).mockReset();
        vi.mocked(sendDirectMessage)
          .mockResolvedValueOnce(ok(undefined))
          .mockResolvedValueOnce(err(error))
          .mockResolvedValue(ok(undefined));
        await runNotifications(env, now);
        await runNotifications(env, nextRun);
        expect(
          vi.mocked(sendDirectMessage).mock.calls.map((call) => call[1]),
          error.message,
        ).toEqual([
          'starts-soon',
          'not-submitted',
          ...(isRetried ? ['not-submitted'] : []),
        ]);
      }
    },
  );
});
