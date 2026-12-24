import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import { answerDiscordDm } from '../actions';

import { randomUUID } from 'node:crypto';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readFixtureUsers,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type {
  NotificationIntegrationFixture,
  NotificationUser,
} from '@/__tests__/helpers/integrationFixture';

const ACTION =
  'action:src/app/(main)/_components/DiscordDmPrompt/actions.ts#answerDiscordDm';
const RPC = 'rpc:answer_current_user_discord_dm';

const SAVED = { success: true, data: undefined };
const refused = (reason: string) => ({
  success: false,
  error: { reason, message: expect.any(String) },
});

type Fixture = NotificationIntegrationFixture;

const appUserId = (fixture: Fixture, kind: NotificationUser) =>
  fixture.actors[kind].identity.appUserId;

/** 利用者 ID から行を引ける形で、fixture の利用者全員の行を読む。 */
const readUsers = async (fixture: Fixture) =>
  new Map(
    (await readFixtureUsers(fixture)).map((user) => [user.user_id, user]),
  );

/** before のうち、指定した利用者の回答だけが保存された状態。 */
const withAnswers = (
  before: Awaited<ReturnType<typeof readUsers>>,
  answers: Readonly<Record<string, boolean>>,
) =>
  new Map(
    [...before].map(([userId, user]) => {
      const enabled = answers[userId];
      return [
        userId,
        isNil(enabled)
          ? user
          : {
              ...user,
              discord_dm_enabled: enabled,
              discord_dm_answered_at: expect.any(String),
              updated_at: expect.any(String),
            },
      ];
    }),
  );

/** 指定した利用者のログインで、画面と同じ Action を呼ぶ。viewer は確認を表示したときの利用者。 */
const answerAs = (
  fixture: Fixture,
  kind: keyof Fixture['actors'],
  viewer: NotificationUser,
  enabled: boolean,
) =>
  withIntegrationRequest(fixture.actors[kind], fixture.journal.ownerTag, () =>
    answerDiscordDm({ viewerId: appUserId(fixture, viewer), enabled }),
  );

/** 操作の間だけ、path を含む通信を障害にする。障害に当たらなければ、確かめたことにしない。 */
const withOutage = async <T>(path: string, operation: () => Promise<T>) => {
  const { fetch } = globalThis;
  let outages = 0;
  const spy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.includes(path)) return fetch(input, init);
      outages += 1;
      return Promise.resolve(
        Response.json({ message: 'down' }, { status: 500 }),
      );
    });
  try {
    const result = await operation();
    expect(outages).toBeGreaterThan(0);
    return result;
  } finally {
    spy.mockRestore();
  }
};

/** 操作の間だけ、本人の行をほかの認証の利用者のものにして、登録の無いログインを作る。 */
const withoutRegistration = async <T>(
  fixture: Fixture,
  kind: NotificationUser,
  operation: () => Promise<T>,
) => {
  const { appUserId: userId, authUserId } = fixture.actors[kind].identity;
  const setAuthUser = async (id: string) => {
    const { error, count } = await createIntegrationAdminClient()
      .from('users')
      .update({ auth_user_id: id }, { count: 'exact' })
      .eq('user_id', userId);
    if (!isNil(error) || count !== 1)
      throw new Error('fixtureの認証の利用者を切り替えられませんでした');
  };
  try {
    await setAuthUser(randomUUID());
    return await operation();
  } finally {
    await setAuthUser(authUserId);
  }
};

describe.sequential('DM通知の確認への回答の利用者JWT境界', () => {
  test(
    '未回答の本人が受け取る・受け取らないで答えると、本人の受信設定と回答日時だけが保存される',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-save',
          variant: 'accept-and-decline',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'creator-only' },
          { role: 'co-operator', actor: 'outsider' },
        ],
        async (fixture, evidence) => {
          const accepting = appUserId(fixture, 'creator-only');
          const declining = appUserId(fixture, 'outsider');
          const before = await readUsers(fixture);
          for (const user of before.values()) {
            expect(user).toMatchObject({
              discord_dm_enabled: false,
              discord_dm_answered_at: null,
            });
          }

          expect(
            await answerAs(fixture, 'creator-only', 'creator-only', true),
          ).toEqual(SAVED);
          expect(await readUsers(fixture)).toEqual(
            withAnswers(before, { [accepting]: true }),
          );

          expect(
            await answerAs(fixture, 'outsider', 'outsider', false),
          ).toEqual(SAVED);
          expect(await readUsers(fixture)).toEqual(
            withAnswers(before, { [accepting]: true, [declining]: false }),
          );
          completeIntegrationCheck(evidence, ACTION, 'persist');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '複数のタブから答えると、最初に成功した回答だけが記録され、後の回答は拒否されて何も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-concurrent',
          variant: 'several-tabs',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { client } = fixture.actors['creator-only'];
          const viewerId = appUserId(fixture, 'creator-only');
          const before = await readUsers(fixture);

          const results = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () =>
              Promise.all(
                // 保存どうしが重なりやすいよう、多めに送る
                Array.from({ length: 10 }, (_, i) => i % 2 === 0).map(
                  async (enabled) => ({
                    enabled,
                    result: await answerDiscordDm({ viewerId, enabled }),
                  }),
                ),
              ),
          );

          const winners = results.filter(({ result }) => result.success);
          const losers = results.filter(({ result }) => !result.success);
          expect(winners).toHaveLength(1);
          expect(losers).toHaveLength(9);
          for (const { result } of losers)
            expect(result).toEqual(refused('already-answered'));
          const [winner] = winners;
          if (isNil(winner)) throw new Error('成功した回答がありません');
          const saved = await readUsers(fixture);
          expect(saved).toEqual(
            withAnswers(before, { [viewerId]: winner.enabled }),
          );

          // 開いたままだった別のタブからの、後の回答。どちらを選んでも元の回答が残る
          for (const enabled of [true, false]) {
            expect(
              await answerAs(fixture, 'creator-only', 'creator-only', enabled),
            ).toEqual(refused('already-answered'));
            const direct = await client.rpc('answer_current_user_discord_dm', {
              p_enabled: enabled,
            });
            expect(direct).toMatchObject({ data: false, error: null });
          }
          expect(await readUsers(fixture)).toEqual(saved);
          completeIntegrationCheck(evidence, ACTION, 'atomicity');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  test(
    '別のアカウントでログインし直しても、前の利用者の回答も、前の利用者に出した確認からの回答も引き継がれない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-account-switch',
          variant: 'switched-account',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'outsider' },
          { role: 'co-operator', actor: 'creator-only' },
        ],
        async (fixture, evidence) => {
          const previous = appUserId(fixture, 'creator-only');
          const current = appUserId(fixture, 'outsider');
          const before = await readUsers(fixture);

          // 前の利用者に出した確認が残っていて、後からログインした人がそこから答えた
          expect(
            await answerAs(fixture, 'outsider', 'creator-only', true),
          ).toEqual(refused('viewer-changed'));
          expect(await readUsers(fixture)).toEqual(before);

          // 前の利用者が答えたあとも、後からログインした人は未回答のままで、自分の回答を選べる
          expect(
            await answerAs(fixture, 'creator-only', 'creator-only', true),
          ).toEqual(SAVED);
          expect(await readUsers(fixture)).toEqual(
            withAnswers(before, { [previous]: true }),
          );
          expect(
            await answerAs(fixture, 'outsider', 'outsider', false),
          ).toEqual(SAVED);
          expect(await readUsers(fixture)).toEqual(
            withAnswers(before, { [previous]: true, [current]: false }),
          );
          completeIntegrationCheck(evidence, ACTION, 'authorization');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しで答えると拒否され、どの利用者の設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async (fixture, evidence) => {
          const before = await readUsers(fixture);

          expect(
            await answerAs(fixture, 'anonymous', 'creator-only', true),
          ).toEqual(refused('viewer-changed'));
          const rpc = await fixture.actors.anonymous.client.rpc(
            'answer_current_user_discord_dm',
            { p_enabled: true },
          );
          expect(rpc.error?.code).toBe('42501');

          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    '登録の無いログインで答えると拒否され、どの利用者の設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-unregistered-deny',
          variant: 'unregistered',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const viewerId = appUserId(fixture, 'creator-only');
          const before = await readUsers(fixture);

          const [action, rpc] = await withIntegrationRequest(
            actors['creator-only'],
            journal.ownerTag,
            () =>
              withoutRegistration(fixture, 'creator-only', async () => [
                await answerDiscordDm({ viewerId, enabled: true }),
                await actors['creator-only'].client.rpc(
                  'answer_current_user_discord_dm',
                  { p_enabled: true },
                ),
              ]),
          );

          expect(action).toEqual(refused('viewer-changed'));
          expect(rpc).toMatchObject({ error: { code: 'P0002' } });
          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    '他人を指定した回答は関数に届かず、正しい呼び出しで変わるのも本人の行だけ',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-own-only',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        async (fixture, evidence) => {
          const { client } = fixture.actors.outsider;
          const before = await readUsers(fixture);

          const named = {
            p_enabled: true,
            p_user_id: appUserId(fixture, 'creator-only'),
          };
          const other = await client.rpc(
            'answer_current_user_discord_dm',
            named,
          );
          expect(other.error?.code).toBe('PGRST202');
          expect(await readUsers(fixture)).toEqual(before);

          const own = await client.rpc('answer_current_user_discord_dm', {
            p_enabled: true,
          });
          expect(own).toMatchObject({ data: true, error: null });
          expect(await readUsers(fixture)).toEqual(
            withAnswers(before, { [appUserId(fixture, 'outsider')]: true }),
          );
          completeIntegrationCheck(evidence, RPC, 'rls');
        },
      );
    },
  );

  test(
    '受け取る・受け取らない以外の値で答えると拒否され、設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-invalid',
          variant: 'not-boolean',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const before = await readUsers(fixture);

          expect(
            // @ts-expect-error 画面を通さない呼び出しは、型に無い値も送れる
            await answerAs(fixture, 'creator-only', 'creator-only', 'true'),
          ).toEqual(refused('failed'));

          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'validation');
        },
      );
    },
  );

  test(
    '未回答の人の保存がDBで失敗すると、受信設定も回答日時も元のまま残る',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-atomic',
          variant: 'null-answer',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const before = await readUsers(fixture);

          const failed = await fixture.actors['creator-only'].client.rpc(
            'answer_current_user_discord_dm',
            // @ts-expect-error 受信設定の列は NULL を受け付けない
            { p_enabled: null },
          );

          expect(failed.error?.code).toBe('23502');
          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  test(
    '認証の問い合わせに失敗したまま答えると、設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-unavailable',
          variant: 'auth-outage',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const viewerId = appUserId(fixture, 'creator-only');
          const before = await readUsers(fixture);

          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () =>
              withOutage('/auth/v1/user', () =>
                answerDiscordDm({ viewerId, enabled: true }),
              ),
          );

          expect(result).toEqual(refused('failed'));
          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
        },
      );
    },
  );

  test(
    '利用者情報の取得に失敗したまま答えると、設定も回答日時も変わらない',
    {
      meta: {
        ledger: {
          caseId: 'dm-answer-unavailable',
          variant: 'lookup-outage',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const viewerId = appUserId(fixture, 'creator-only');
          const before = await readUsers(fixture);

          const result = await withIntegrationRequest(
            fixture.actors['creator-only'],
            fixture.journal.ownerTag,
            () =>
              withOutage('/rpc/get_current_user', () =>
                answerDiscordDm({ viewerId, enabled: true }),
              ),
          );

          expect(result).toEqual(refused('failed'));
          expect(await readUsers(fixture)).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
        },
      );
    },
  );
});
