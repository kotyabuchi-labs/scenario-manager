import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import worker, { PushSender } from '../../index';
import { HOUR_MS } from '../../notifications/constants';
import { toJstDateKey } from '../../notifications/format';
import { EVERY_MINUTE_CRON } from '../../schedules';

import {
  installDiscordBotNetwork,
  PUSH_SERVICE,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { createPushBrowser } from '@/__tests__/helpers/pushBrowser';
import { Constants } from '@/db/types';
import { parseJstInput } from '@/lib/dateTime';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';
import type { Enums, TablesInsert } from '@/db/types';

/** この Worker 自身を呼ぶ口。Bot を動かすたびに、その Bot の PushSender につなぐ */
const loopback = vi.hoisted(() => ({
  deliverNext: async (): Promise<void> => {},
}));
vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  exports: { PushSender: { deliverNext: () => loopback.deliverNext() } },
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
vi.mock('@/lib/webPush/vapidPublicKey', async () => {
  const { testVapidKeys } = await import('@/__tests__/helpers/vapidKeys');
  return { VAPID_PUBLIC_KEY: testVapidKeys.publicKey };
});

const RUN = 'function:src/workers/discord-bot/index.ts#default/scheduled';
const DELIVER =
  'function:src/workers/discord-bot/index.ts#PushSender/deliverNext';
const REMINDER_RPC = 'rpc:enqueue_push_reminders';
const CLAIM_RPC = 'rpc:claim_push_delivery';
const COUNT_RPC = 'rpc:count_pending_push_deliveries';
const EXECUTION_CONTEXT = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
};
/** リマインダーの Cron（wrangler.jsonc の triggers.crons） */
const NOTIFICATION_CRON = '*/10 * * * *';
const DISCORD_ID = '900000000000000011';

const messageSchema = z.strictObject({
  title: z.string(),
  body: z.string(),
  path: z.string(),
});

type Fixture = NotificationIntegrationFixture;
type Admin = ReturnType<typeof createIntegrationAdminClient>;
type Notice = Omit<TablesInsert<'notifications'>, 'recipient_id' | 'actor_id'>;

const userIdOf = ({ actors }: Fixture, kind: NotificationUser) =>
  actors[kind].identity.appUserId;

/** GM の2つのブラウザ（pc・phone）と、プレイヤーの1つ（player）を届け先にして Bot を動かす */
const withBrowsers = async (
  fixture: Fixture,
  operation: (context: {
    admin: Admin;
    network: ReturnType<typeof installDiscordBotNetwork>;
    /** 1分ごとの処理を1回動かす */
    runBot: () => Promise<void>;
    /** リマインダーの処理を、その時刻に2つ同時に動かす */
    runReminders: (now: Date) => Promise<void>;
    /** 前に呼んでから OS の通知が届いたブラウザと、その中身 */
    takeShown: () => ({ browser: string } & z.infer<typeof messageSchema>)[];
    /** GM あての通知を作り、その ID を返す */
    notify: (...notices: Notice[]) => Promise<string[]>;
    readBrowsers: () => Promise<string[]>;
  }) => Promise<void>,
) => {
  const admin = createIntegrationAdminClient();
  const keeperId = userIdOf(fixture, 'keeper-only');
  const playerId = userIdOf(fixture, 'confirmed-player');
  const userIds = [keeperId, playerId];
  const browsers = new Map(
    ['pc', 'phone', 'player'].map((name) => [
      `${PUSH_SERVICE}/${keeperId}/${name}`,
      { name, ...createPushBrowser() },
    ]),
  );
  const network = installDiscordBotNetwork({
    guildOwnerDiscordId: DISCORD_ID,
    now: new Date(),
  });
  loopback.deliverNext = () =>
    new PushSender(EXECUTION_CONTEXT, network.env).deliverNext();
  const runCron = (cron: string, now: Date) =>
    worker.scheduled(
      { cron, scheduledTime: now.getTime(), noRetry: () => {} },
      network.env,
    );
  try {
    const registered = await admin.from('push_subscriptions').insert(
      [...browsers].map(([endpoint, { name, keys }]) => ({
        user_id: name === 'player' ? playerId : keeperId,
        endpoint,
        ...keys,
      })),
    );
    expect(registered.error).toBeNull();
    await operation({
      admin,
      network,
      runBot: () => {
        const now = new Date();
        return runBotAt(now, () => runCron(EVERY_MINUTE_CRON, now));
      },
      runReminders: (now) =>
        runBotAt(now, async () => {
          await Promise.all([
            runCron(NOTIFICATION_CRON, now),
            runCron(NOTIFICATION_CRON, now),
          ]);
        }),
      takeShown: () =>
        network
          .takePushed()
          .map(({ endpoint, body }) => {
            const browser = browsers.get(endpoint);
            if (isNil(browser))
              throw new Error('届け先にない URL に送りました');
            return {
              browser: browser.name,
              ...messageSchema.parse(browser.decrypt(body)),
            };
          })
          .toSorted((a, b) => a.browser.localeCompare(b.browser)),
      notify: async (...notices) => {
        const { data, error } = await admin
          .from('notifications')
          .insert(
            notices.map((notice) => ({
              recipient_id: keeperId,
              actor_id: userIdOf(fixture, 'creator-only'),
              ...notice,
            })),
          )
          .select('notification_id');
        if (isNil(data)) throw error;
        return data.map(({ notification_id }) => notification_id);
      },
      readBrowsers: async () => {
        const { data, error } = await admin
          .from('push_subscriptions')
          .select('endpoint')
          .in('user_id', userIds);
        if (isNil(data)) throw error;
        return data
          .map(({ endpoint }) => browsers.get(endpoint)?.name ?? endpoint)
          .toSorted();
      },
    });
  } finally {
    network.restore();
    // 残っていると、fixture は利用者を消せない
    for (const table of [
      'push_deliveries',
      'push_subscriptions',
      'notification_opt_outs',
    ] as const) {
      const removed = await admin.from(table).delete().in('user_id', userIds);
      expect(removed.error).toBeNull();
    }
  }
};

describe.sequential('プッシュ通知を送る', () => {
  test(
    '通知が作られると、本人のすべてのブラウザに1回だけ届き、もう一度動かしても、届いたか分からなくても、送り直さない',
    {
      meta: {
        ledger: {
          caseId: 'push-delivery-once',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          await withBrowsers(
            fixture,
            async ({ network, runBot, takeShown, notify }) => {
              const received = {
                type: 'APPLICATION_RECEIVED',
                session_id: fixture.session.sessionId,
              } as const;
              await runBot();
              expect(takeShown()).toEqual([]);

              const [first] = await notify(received);
              // 前の回が終わらないうちに次の回が始まっても、同じ予定は送らない
              await Promise.all([runBot(), runBot()]);
              const shown = takeShown();
              expect(shown.map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
              ]);
              for (const { title, body, path } of shown) {
                expect(title).toBe('参加申請');
                expect(body).toContain('に参加を申請しました');
                expect(path).toBe(`/notifications/${first}/open`);
              }
              await runBot();
              expect(takeShown()).toEqual([]);

              // 配信サービスは受け取ったが、その返事が届かない
              await notify(received);
              await network.withFault(
                ({ service, path }) =>
                  service === 'push' && path.endsWith('/pc')
                    ? 'lose-response'
                    : null,
                runBot,
              );
              expect(takeShown().map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
              ]);
              await runBot();
              expect(takeShown()).toEqual([]);
            },
          );
          completeIntegrationCheck(evidence, RUN, 'persist');
          completeIntegrationCheck(evidence, DELIVER, 'persist');
          completeIntegrationCheck(evidence, CLAIM_RPC, 'persist');
          completeIntegrationCheck(evidence, CLAIM_RPC, 'atomicity');
          completeIntegrationCheck(evidence, COUNT_RPC, 'response');
        },
      );
    },
  );

  test(
    '無効になった届け先は消えてほかのブラウザには届き続け、一時的に断られた分は時間を空けて届く',
    {
      meta: {
        ledger: {
          caseId: 'push-delivery-gone',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          await withBrowsers(
            fixture,
            async ({
              admin,
              network,
              runBot,
              takeShown,
              notify,
              readBrowsers,
            }) => {
              const received = {
                type: 'APPLICATION_RECEIVED',
                session_id: fixture.session.sessionId,
              } as const;
              const waitForRetry = async () => {
                const moved = await admin
                  .from('push_deliveries')
                  .update({ available_at: new Date().toISOString() })
                  .eq('user_id', userIdOf(fixture, 'keeper-only'))
                  .is('claimed_at', null)
                  .gt('available_at', new Date().toISOString());
                expect(moved.error).toBeNull();
              };

              // 配信サービスか DB が一時的に使えない間は、送らずに残す
              await notify(received);
              network.respondToPush(() => 503);
              await runBot();
              await waitForRetry();
              network.respondToPush(() => 201);
              await network.withFault(
                ({ service, path }) =>
                  service === 'db' && path.startsWith('/notifications?')
                    ? 'fail'
                    : null,
                runBot,
              );
              // 空けた時間がたつまでは送らない
              await runBot();
              expect(takeShown()).toEqual([]);
              await waitForRetry();
              await runBot();
              expect(takeShown().map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
              ]);

              const sentTo: string[] = [];
              network.respondToPush((endpoint) => {
                sentTo.push(endpoint);
                return endpoint.endsWith('/pc') ? 410 : 201;
              });
              await notify(received);
              await runBot();
              expect(sentTo).toHaveLength(2);
              expect(await readBrowsers()).toEqual(['phone', 'player']);

              sentTo.length = 0;
              await notify(received);
              await runBot();
              expect(sentTo).toEqual([expect.stringMatching(/\/phone$/u)]);
            },
          );
          completeIntegrationCheck(evidence, RUN, 'persist');
          completeIntegrationCheck(evidence, DELIVER, 'persist');
        },
      );
    },
  );

  test(
    'オンの種類はすべて届き、オフにした種類は OS の通知だけが出ない',
    {
      meta: {
        ledger: {
          caseId: 'push-delivery-kinds',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          await withBrowsers(
            fixture,
            async ({ admin, runBot, takeShown, notify }) => {
              const keeperId = userIdOf(fixture, 'keeper-only');
              const { feedback, session } = fixture;
              if (isNil(feedback)) throw new Error('投稿がありません');
              // 1回に送る数の上限があるので、ブラウザを1つにして確かめる
              const only = await admin
                .from('push_subscriptions')
                .delete()
                .like('endpoint', `%/${keeperId}/phone`);
              expect(only.error).toBeNull();
              const noticeOf = (type: Enums<'notification_type'>): Notice => {
                if (type === 'FEEDBACK_COMMENT')
                  return {
                    type,
                    feedback_id: feedback.feedbackId,
                    comment_id: feedback.commentId,
                  };
                if (type === 'FEEDBACK_STATUS_CHANGED')
                  return {
                    type,
                    feedback_id: feedback.feedbackId,
                    feedback_status: 'PLANNED',
                  };
                return { type, session_id: session.sessionId };
              };
              const allTypes = Constants.public.Enums.notification_type;
              /** すべての種類の通知を作り、OS の通知が出た種類と、その中身を返す */
              const notifyAll = async () => {
                const shown = new Map<
                  string,
                  ReturnType<typeof takeShown>[number]
                >();
                for (const type of allTypes) {
                  const [id] = await notify(noticeOf(type));
                  await runBot();
                  for (const message of takeShown()) {
                    expect(message.path).toBe(`/notifications/${id}/open`);
                    shown.set(type, message);
                  }
                }
                return shown;
              };

              const shown = await notifyAll();
              expect([...shown.keys()]).toEqual([...allTypes]);
              // 参加していない人に届く通知でも、セッションの名前が出る
              const named = await admin
                .from('game_sessions')
                .select('session_name')
                .eq('game_session_id', session.sessionId)
                .single();
              for (const type of [
                'SESSION_INVITED',
                'KEEPER_REPLACED',
                'APPLICATION_REJECTED',
                'PARTICIPANT_REMOVED',
              ])
                expect(shown.get(type)?.body).toContain(
                  named.data?.session_name,
                );

              const optedOut = await admin
                .from('notification_opt_outs')
                .insert([
                  {
                    user_id: keeperId,
                    channel: 'WEB_PUSH',
                    kind: 'APPLICATION',
                  },
                  { user_id: keeperId, channel: 'WEB_PUSH', kind: 'FEEDBACK' },
                ]);
              expect(optedOut.error).toBeNull();
              const cleared = await admin
                .from('notifications')
                .delete()
                .eq('recipient_id', keeperId);
              expect(cleared.error).toBeNull();
              const off: string[] = [
                'APPLICATION_RECEIVED',
                'PARTICIPANT_WITHDRAWN',
                'FEEDBACK_STATUS_CHANGED',
                'FEEDBACK_COMMENT',
              ];
              expect([...(await notifyAll()).keys()]).toEqual(
                allTypes.filter((type) => !off.includes(type)),
              );
              const header = await admin
                .from('notifications')
                .select('type')
                .eq('recipient_id', keeperId);
              // ヘッダーの通知は、オフにした種類も作られる
              expect(header.data?.map(({ type }) => type).toSorted()).toEqual(
                allTypes.toSorted(),
              );
            },
          );
          completeIntegrationCheck(evidence, RUN, 'persist');
        },
        { feedback: { officialComment: true } },
      );
    },
  );

  test(
    '送る予定を足せなくても、ヘッダーの通知は作られる',
    {
      meta: {
        ledger: {
          caseId: 'push-delivery-enqueue-failure',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          await withBrowsers(
            fixture,
            async ({ admin, runBot, takeShown, notify }) => {
              const keeperId = userIdOf(fixture, 'keeper-only');
              const id = crypto.randomUUID();
              // 同じ鍵の記録を先に作り、トリガーの中の追加を一意制約で失敗させる
              const { data: subscriptions } = await admin
                .from('push_subscriptions')
                .select('subscription_id')
                .eq('user_id', keeperId);
              const blocked = await admin.from('push_deliveries').insert(
                (subscriptions ?? []).map(({ subscription_id }) => ({
                  user_id: keeperId,
                  subscription_id,
                  event_key: `notification:${id}`,
                  payload: {},
                  expires_at: new Date().toISOString(),
                })),
              );
              expect(blocked.error).toBeNull();

              expect(
                await notify({
                  notification_id: id,
                  type: 'APPLICATION_RECEIVED',
                  session_id: fixture.session.sessionId,
                }),
              ).toEqual([id]);
              await runBot();
              expect(takeShown()).toEqual([]);
            },
          );
          completeIntegrationCheck(evidence, RUN, 'atomicity');
        },
      );
    },
  );

  test(
    'Discord の DM を受け取らない人にも、セッションの開始の前日と1時間前に1回ずつ届き、オフにした種類は届かない',
    {
      meta: {
        ledger: {
          caseId: 'push-reminder-start',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          const startAt = fixture.session.timeBlock?.startAt;
          if (isNil(startAt)) throw new Error('確定した日程がありません');
          const start = Date.parse(startAt);
          await withBrowsers(
            fixture,
            async ({ admin, network, runBot, runReminders, takeShown }) => {
              const optedOut = await admin
                .from('notification_opt_outs')
                .insert({
                  user_id: userIdOf(fixture, 'confirmed-player'),
                  channel: 'WEB_PUSH',
                  kind: 'SESSION_DAY_BEFORE',
                });
              expect(optedOut.error).toBeNull();

              const dayBefore = new Date(start - 23 * HOUR_MS);
              await runReminders(dayBefore);
              await runBot();
              const first = takeShown();
              expect(first.map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
              ]);
              for (const { title, body, path } of first) {
                expect(title).toBe('セッションの開始');
                expect(body).toContain('の開始が近づいています\n');
                expect(path).toBe(`/sessions/${fixture.session.sessionId}`);
              }
              await runReminders(dayBefore);
              await runBot();
              expect(takeShown()).toEqual([]);

              await runReminders(new Date(start - HOUR_MS / 2));
              await runBot();
              const second = takeShown();
              expect(second.map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
                'player',
              ]);
              for (const { body } of second)
                expect(body).toMatch(/^まもなく「.+」が始まります\n/);
              expect(network.takeDelivered()).toEqual([]);
            },
          );
          completeIntegrationCheck(evidence, RUN, 'persist');
          completeIntegrationCheck(evidence, REMINDER_RPC, 'persist');
          completeIntegrationCheck(evidence, REMINDER_RPC, 'atomicity');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );

  test(
    'Discord の DM を受け取らない人にも、20時台にスケジュールの未提出と日程の確定待ちが届く',
    {
      meta: {
        ledger: {
          caseId: 'push-reminder-schedule',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          const { sessionId } = fixture.session;
          // 送る期限はその日の終わりなので、今日の20時台にする
          const now = parseJstInput(`${toJstDateKey(new Date())}T20:05:00`);
          await withBrowsers(
            fixture,
            async ({ admin, network, runBot, runReminders, takeShown }) => {
              await runReminders(now);
              await runBot();
              const missing = takeShown();
              expect(missing.map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
                'player',
              ]);
              for (const { title, path } of missing) {
                expect(title).toBe('スケジュール');
                expect(path).toBe(
                  `/sessions/${sessionId}/schedule/availability`,
                );
              }

              const submitted = await admin
                .from('session_availability_time_blocks')
                .insert(
                  (['keeper-only', 'confirmed-player'] as const).map(
                    (kind) => ({
                      availability_time_block_id: ulid(),
                      session_id: sessionId,
                      user_id: userIdOf(fixture, kind),
                      start_at: '2027-02-01T11:00:00Z',
                      end_at: '2027-02-01T14:00:00Z',
                    }),
                  ),
                );
              expect(submitted.error).toBeNull();
              await runReminders(now);
              await runBot();
              const ready = takeShown();
              expect(ready.map(({ browser }) => browser)).toEqual([
                'pc',
                'phone',
              ]);
              for (const { title, path } of ready) {
                expect(title).toBe('日程');
                expect(path).toBe(`/sessions/${sessionId}/schedule/confirm`);
              }
              expect(network.takeDelivered()).toEqual([]);
            },
          );
          completeIntegrationCheck(evidence, RUN, 'persist');
        },
      );
    },
  );
});
