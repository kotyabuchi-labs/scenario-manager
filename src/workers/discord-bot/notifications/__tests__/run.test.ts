import { beforeEach, describe, expect, it, vi } from 'vitest';

import { log } from '../../__tests__/recordedLogger';
import {
  DiscordApiError,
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
import { MAX_DISCORD_REQUESTS, runNotifications } from '../run';

import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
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
const now = new Date('2026-12-09T03:00:00Z'); // 12:00 JST（リマインド時間外）

/** 新着シナリオを n 件、通知先1サーバーで用意する */
const givenScenarios = (count: number) => {
  vi.mocked(fetchNotifyGuilds).mockResolvedValue(
    ok([
      {
        guild_id: 'g1',
        notify_channel_id: 'c1',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]),
  );
  vi.mocked(fetchRecentScenarios).mockResolvedValue(
    ok(
      Array.from({ length: count }, (_, i) => ({
        scenario_id: `s${i}`,
        name: `シナリオ${i}`,
        author: null,
        description: null,
        created_at: '2026-12-09T00:00:00Z',
      })),
    ),
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(enqueueReminders).mockResolvedValue(ok(undefined));
  givenScenarios(0);
  vi.mocked(fetchUpcomingScheduleBlocks).mockResolvedValue(ok([]));
  vi.mocked(fetchAdjustingSessions).mockResolvedValue(ok([]));
  vi.mocked(fetchSessionsByIds).mockResolvedValue(ok([]));
  vi.mocked(fetchConfirmedParticipants).mockResolvedValue(ok([]));
  vi.mocked(fetchAvailabilities).mockResolvedValue(ok([]));
  vi.mocked(fetchUsersByIds).mockResolvedValue(ok([]));
  vi.mocked(fetchSentKeys).mockResolvedValue(ok(new Set()));
  vi.mocked(claimNotifications).mockImplementation(async (_env, keys) =>
    ok(new Set(keys)),
  );
  vi.mocked(recordDelivered).mockResolvedValue(ok(undefined));
  vi.mocked(releaseNotifications).mockResolvedValue(ok(undefined));
  vi.mocked(sendChannelMessage).mockResolvedValue(ok(undefined));
  vi.mocked(sendDirectMessage).mockResolvedValue(ok(undefined));
});

describe('runNotifications', () => {
  it('未送信の通知だけを送り、結果を記録する', async () => {
    givenScenarios(2);
    vi.mocked(fetchSentKeys).mockResolvedValue(
      ok(new Set(['scenario_new:s0:g1'])),
    );
    const summary = await runNotifications(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(1);
    expect(recordDelivered).toHaveBeenCalledWith(env, ['scenario_new:s1:g1']);
    expect(summary).toEqual({
      planned: 1,
      delivered: 1,
      failed: 0,
      deferred: 0,
    });
  });

  it('Discord API の呼び出し上限を超える分は次回に回す', async () => {
    givenScenarios(MAX_DISCORD_REQUESTS + 5);
    const summary = await runNotifications(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(MAX_DISCORD_REQUESTS);
    expect(summary.deferred).toBe(5);
  });

  it('送れないと確認できた通知は記録を残し、再送しない', async () => {
    givenScenarios(1);
    vi.mocked(sendChannelMessage).mockResolvedValue(
      err(new DiscordApiError(403, 'Missing Access')),
    );
    const summary = await runNotifications(env, now);
    expect(claimNotifications).toHaveBeenCalledWith(env, [
      'scenario_new:s0:g1',
    ]);
    expect(recordDelivered).not.toHaveBeenCalled();
    expect(releaseNotifications).not.toHaveBeenCalled();
    expect(summary.failed).toBe(1);
  });

  it('一時的な失敗は記録を消して次回に再送する', async () => {
    givenScenarios(2);
    vi.mocked(sendChannelMessage)
      .mockResolvedValueOnce(err(new DiscordApiError(500, 'error')))
      .mockResolvedValueOnce(ok(undefined));
    const summary = await runNotifications(env, now);
    expect(recordDelivered).toHaveBeenCalledWith(env, ['scenario_new:s1:g1']);
    expect(releaseNotifications).toHaveBeenCalledWith(env, [
      'scenario_new:s0:g1',
    ]);
    expect(summary).toEqual({
      planned: 2,
      delivered: 1,
      failed: 0,
      deferred: 1,
    });
  });

  it('レート制限を受けたら残りの送信をやめる', async () => {
    givenScenarios(3);
    vi.mocked(sendChannelMessage).mockResolvedValue(
      err(new DiscordApiError(429, 'rate limited')),
    );
    const summary = await runNotifications(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(1);
    expect(recordDelivered).not.toHaveBeenCalled();
    expect(vi.mocked(releaseNotifications).mock.calls[0]?.[1]).toHaveLength(3);
    expect(summary.deferred).toBe(3);
  });

  it('ほかの実行が先に記録した通知は送らない', async () => {
    givenScenarios(2);
    vi.mocked(claimNotifications).mockResolvedValue(
      ok(new Set(['scenario_new:s1:g1'])),
    );
    await runNotifications(env, now);
    expect(sendChannelMessage).toHaveBeenCalledTimes(1);
    expect(recordDelivered).toHaveBeenCalledWith(env, ['scenario_new:s1:g1']);
    expect(releaseNotifications).not.toHaveBeenCalled();
  });

  it('送信の途中で例外が起きたら、届いたか分からない通知の記録は残す', async () => {
    givenScenarios(3);
    vi.mocked(sendChannelMessage)
      .mockResolvedValueOnce(ok(undefined))
      .mockRejectedValueOnce(new Error('boom'));
    await expect(runNotifications(env, now)).rejects.toThrow('boom');
    expect(recordDelivered).toHaveBeenCalledWith(env, ['scenario_new:s0:g1']);
    expect(releaseNotifications).toHaveBeenCalledWith(env, [
      'scenario_new:s2:g1',
    ]);
  });

  it('送信済みキーを取得できなければ何も送らない（二重送信防止）', async () => {
    givenScenarios(1);
    vi.mocked(fetchSentKeys).mockResolvedValue(err(new Error('db down')));
    const summary = await runNotifications(env, now);
    expect(sendChannelMessage).not.toHaveBeenCalled();
    expect(claimNotifications).not.toHaveBeenCalled();
    expect(summary.deferred).toBe(1);
  });

  it('参加者の取得に失敗したら個人宛ての通知を送らない', async () => {
    vi.mocked(fetchUpcomingScheduleBlocks).mockResolvedValue(
      ok([
        {
          game_schedule_time_block_id: 'b1',
          session_id: 'gs1',
          start_at: '2026-12-09T10:00:00Z',
          end_at: '2026-12-09T14:00:00Z',
        },
      ]),
    );
    vi.mocked(fetchSessionsByIds).mockResolvedValue(
      ok([
        {
          game_session_id: 'gs1',
          session_name: '卓A',
          session_phase: 'PREPARATION',
          schedule_phase: 'CONFIRMED',
          manager_ids: ['u-gm', 'u-creator'],
          rescheduled_at: null,
          scenario: null,
          keeper: null,
        },
      ]),
    );
    vi.mocked(fetchConfirmedParticipants).mockResolvedValue(
      err(new Error('db down')),
    );
    const summary = await runNotifications(env, now);
    expect(sendDirectMessage).not.toHaveBeenCalled();
    expect(summary.planned).toBe(0);
  });

  it('日程調整中のセッションは、リマインドを送る20時台だけ取得する', async () => {
    const sessionId = '01J00000000000000000000001';
    const player = '01J00000000000000000000003';
    vi.mocked(fetchAdjustingSessions).mockResolvedValue(
      ok([
        {
          game_session_id: sessionId,
          session_name: '卓A',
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
          session_id: sessionId,
          user_id: player,
          participant_status: 'CONFIRMED',
          participant_type: 'PLAYER',
        },
      ]),
    );
    vi.mocked(fetchUsersByIds).mockResolvedValue(
      ok([
        {
          user_id: player,
          discord_account_id: '300000000000000002',
          discord_dm_enabled: true,
          notification_opt_outs: [],
        },
      ]),
    );

    // 19:59 JST と 21:00 JST
    await runNotifications(env, new Date('2026-12-09T10:59:59Z'));
    await runNotifications(env, new Date('2026-12-09T12:00:00Z'));
    expect(fetchAdjustingSessions).not.toHaveBeenCalled();
    expect(fetchAvailabilities).not.toHaveBeenCalled();
    expect(sendDirectMessage).not.toHaveBeenCalled();

    // 20:00 JST と 20:50 JST
    await runNotifications(env, new Date('2026-12-09T11:00:00Z'));
    await runNotifications(env, new Date('2026-12-09T11:50:00Z'));
    expect(fetchAdjustingSessions).toHaveBeenCalledTimes(2);
    expect(sendDirectMessage).toHaveBeenCalledTimes(2);
  });

  describe('プッシュ通知でも送るリマインダー', () => {
    /** 19:30 JST。30分後に始まるセッションに、参加者が1人いる */
    const beforeStart = new Date('2026-12-09T10:30:00Z');
    const sessionId = '01SESSION00000000000000000';
    beforeEach(() => {
      vi.mocked(fetchUpcomingScheduleBlocks).mockResolvedValue(
        ok([
          {
            game_schedule_time_block_id: 'b1',
            session_id: sessionId,
            start_at: '2026-12-09T11:00:00Z',
            end_at: '2026-12-09T14:00:00Z',
          },
        ]),
      );
      vi.mocked(fetchSessionsByIds).mockResolvedValue(
        ok([
          {
            game_session_id: sessionId,
            session_name: '卓A',
            session_phase: 'PREPARATION',
            schedule_phase: 'CONFIRMED',
            manager_ids: [],
            rescheduled_at: null,
            scenario: null,
            keeper: null,
          },
        ]),
      );
      vi.mocked(fetchConfirmedParticipants).mockResolvedValue(
        ok([
          {
            session_id: sessionId,
            user_id: 'u1',
            participant_status: 'CONFIRMED',
            participant_type: 'PLAYER',
          },
        ]),
      );
      vi.mocked(fetchUsersByIds).mockResolvedValue(
        ok([
          {
            user_id: 'u1',
            discord_account_id: '300000000000000002',
            discord_dm_enabled: true,
            notification_opt_outs: [],
          },
        ]),
      );
    });

    it(
      '送る予定を足せなくても、DM は送る',
      { meta: { commonEvidence: ['bot-push-reminder-failure'] } },
      async () => {
        vi.mocked(enqueueReminders).mockResolvedValue(
          err(new Error('足せない')),
        );
        await runNotifications(env, beforeStart);
        expect(sendDirectMessage).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledWith(expect.stringContaining('足せない'));
      },
    );

    it('DM を受け取る設定かを確認できなくても、送る予定には足す', async () => {
      vi.mocked(fetchUsersByIds).mockResolvedValue(err(new Error('db down')));
      await runNotifications(env, beforeStart);
      expect(sendDirectMessage).not.toHaveBeenCalled();
      expect(enqueueReminders).toHaveBeenCalledExactlyOnceWith(env, [
        expect.objectContaining({
          user_id: 'u1',
          event_key: 'session_upcoming:b1:hour:u1',
          kind: 'SESSION_HOUR_BEFORE',
        }),
      ]);
    });

    it('参加者を確認できなければ、送る予定に足さない', async () => {
      vi.mocked(fetchConfirmedParticipants).mockResolvedValue(
        err(new Error('db down')),
      );
      await runNotifications(env, beforeStart);
      expect(enqueueReminders).not.toHaveBeenCalled();
    });
  });

  it('対象が無ければ DB の送信済み確認も呼ばない', async () => {
    const summary = await runNotifications(env, now);
    expect(fetchSentKeys).not.toHaveBeenCalled();
    expect(fetchSessionsByIds).not.toHaveBeenCalled();
    expect(summary).toEqual({
      planned: 0,
      delivered: 0,
      failed: 0,
      deferred: 0,
    });
  });
});
