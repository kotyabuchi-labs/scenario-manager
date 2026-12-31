import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { fixtureUserName } from '../../../../../../e2e/fixtures/fixtureUserName';
import { removeFollowerAction, setFollowAction } from '../follow/actions';
import { getUserViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const PAGE = 'page:src/app/(main)/users/[id]/page.tsx';
const SET_FOLLOW =
  'action:src/app/(main)/users/[id]/follow/actions.ts#setFollowAction';
const REMOVE_FOLLOWER =
  'action:src/app/(main)/users/[id]/follow/actions.ts#removeFollowerAction';

const LOGIN_REQUIRED = {
  success: false,
  error: { reason: 'unauthenticated', message: 'ログインが必要です' },
};
const SAVED = { success: true, data: undefined };
const FOLLOW_FAILED = {
  success: false,
  error: { message: 'フォローを変更できませんでした' },
};
const INSUFFICIENT_PRIVILEGE = '42501';
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

type Actor = keyof ScenarioSearchIntegrationFixture['actors'];
type Person = Exclude<Actor, 'anonymous'>;

const withFollows = (
  context: Parameters<typeof withScenarioSearchIntegrationFixture>[0],
  actor: Actor,
  operation: Parameters<typeof withScenarioSearchIntegrationFixture>[3],
) =>
  withScenarioSearchIntegrationFixture(
    context,
    [{ role: 'operator', actor }],
    [{ name: 'シナリオ' }],
    operation,
  );

const helpersOf = ({ actors, journal }: ScenarioSearchIntegrationFixture) => {
  const idOf = (person: Person) => actors[person].identity.appUserId;
  const pair = (follower: Person, followee: Person) => ({
    follower_id: idOf(follower),
    followee_id: idOf(followee),
  });
  const people = (
    ['creator-only', 'keeper-only', 'confirmed-player', 'outsider'] as const
  ).map(idOf);
  return {
    idOf,
    pair,
    /** 本人の JWT で、画面を通さずにフォローする。 */
    follow: async (follower: Person, followee: Person) => {
      const { error } = await actors[follower].client
        .from('user_follows')
        .insert(pair(follower, followee));
      expect(error).toBeNull();
    },
    /** 他人の行が増えていないことまで見るため、RLS を通さず全員分を読む。 */
    read: async () => {
      const { data, error } = await createIntegrationAdminClient()
        .from('user_follows')
        .select('follower_id, followee_id')
        .or(
          `follower_id.in.(${people.join()}),followee_id.in.(${people.join()})`,
        )
        .order('created_at');
      if (!isNil(error) || isNil(data))
        throw new Error('フォローの行を読み取れませんでした');
      return data;
    },
    as: <T>(actor: Actor, operation: () => Promise<T>) =>
      withIntegrationRequest(actors[actor], journal.ownerTag, operation),
  };
};

describe.sequential('フォローの保存と権限', () => {
  test(
    'フォローする・やめる・フォロワーを外すと、本人のフォローだけが変わり、一覧は新しい順になる',
    {
      meta: {
        ledger: {
          caseId: 'user-follow-persist',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withFollows(
        context,
        'confirmed-player',
        async (fixture, evidence) => {
          const { idOf, pair, follow, read, as } = helpersOf(fixture);
          const viewOf = async (viewer: Actor, person: Person) => {
            const result = await as(viewer, () =>
              getUserViewModel(`@${fixtureUserName(idOf(person))}`),
            );
            if (!result.success) throw result.error;
            return result.data?.follow;
          };
          const ownPeople = async () => {
            const view = await viewOf('confirmed-player', 'confirmed-player');
            if (view?.type !== 'own') throw new Error('自分のページではない');
            return {
              following: view.people?.following.map(({ userId }) => userId),
              followers: view.people?.followers.map(({ userId }) => userId),
            };
          };
          expect(await ownPeople()).toEqual({ following: [], followers: [] });

          await follow('keeper-only', 'confirmed-player');
          await follow('outsider', 'confirmed-player');
          for (const person of ['keeper-only', 'creator-only'] as const) {
            vi.mocked(revalidatePath).mockClear();
            expect(
              await as('confirmed-player', () =>
                setFollowAction(idOf(person), true),
              ),
            ).toEqual(SAVED);
            expect(vi.mocked(revalidatePath).mock.calls).toEqual([
              ['/(main)/users/[id]', 'page'],
            ]);
          }
          expect(await ownPeople()).toEqual({
            following: [idOf('creator-only'), idOf('keeper-only')],
            followers: [idOf('outsider'), idOf('keeper-only')],
          });
          expect(await viewOf('confirmed-player', 'keeper-only')).toEqual({
            type: 'other',
            isLoggedIn: true,
            isFollowing: true,
          });

          expect(
            await as('confirmed-player', () =>
              setFollowAction(idOf('keeper-only'), false),
            ),
          ).toEqual(SAVED);
          expect(
            await as('confirmed-player', () =>
              removeFollowerAction(idOf('outsider')),
            ),
          ).toEqual(SAVED);
          // 相手からのフォローと、ほかの人へのフォローは残る
          expect(await read()).toEqual([
            pair('keeper-only', 'confirmed-player'),
            pair('confirmed-player', 'creator-only'),
          ]);
          expect(await viewOf('confirmed-player', 'keeper-only')).toEqual({
            type: 'other',
            isLoggedIn: true,
            isFollowing: false,
          });

          completeIntegrationCheck(evidence, SET_FOLLOW, 'persist');
          completeIntegrationCheck(evidence, REMOVE_FOLLOWER, 'persist');
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  test(
    '未ログインでは、Action からも DB を直接呼んでも、フォローを作れず、消せない',
    {
      meta: {
        ledger: {
          caseId: 'user-follow-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withFollows(context, 'anonymous', async (fixture, evidence) => {
        const { idOf, pair, follow, read, as } = helpersOf(fixture);
        await follow('outsider', 'keeper-only');
        vi.mocked(revalidatePath).mockClear();

        for (const operation of [
          () => setFollowAction(idOf('keeper-only'), true),
          () => setFollowAction(idOf('keeper-only'), false),
          () => removeFollowerAction(idOf('outsider')),
        ])
          expect(await as('anonymous', operation)).toEqual(LOGIN_REQUIRED);
        const table = () =>
          fixture.actors.anonymous.client.from('user_follows');
        const created = await table().insert(
          pair('confirmed-player', 'keeper-only'),
        );
        expect(created.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
        const removed = await table()
          .delete()
          .match(pair('outsider', 'keeper-only'));
        expect(removed.error?.code).toBe(INSUFFICIENT_PRIVILEGE);

        expect(await read()).toEqual([pair('outsider', 'keeper-only')]);
        expect(revalidatePath).not.toHaveBeenCalled();
        completeIntegrationCheck(evidence, SET_FOLLOW, 'authorization');
        completeIntegrationCheck(evidence, REMOVE_FOLLOWER, 'authorization');
      });
    },
  );

  test(
    'ほかの利用者のフォローは、DB を直接呼んでも作れず、変えられず、消せない',
    {
      meta: {
        ledger: {
          caseId: 'user-follow-others',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withFollows(context, 'outsider', async (fixture, evidence) => {
        const { idOf, pair, follow, read, as } = helpersOf(fixture);
        await follow('confirmed-player', 'keeper-only');
        await follow('outsider', 'creator-only');
        const initial = await read();
        const table = () => fixture.actors.outsider.client.from('user_follows');

        // ほかの人どうしのフォローも、ほかの人に自分をフォローさせることもできない
        for (const target of [
          pair('creator-only', 'keeper-only'),
          pair('creator-only', 'outsider'),
        ]) {
          const { error } = await table().insert(target);
          expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);
        }
        const handedOver = await table()
          .update({ follower_id: idOf('keeper-only') })
          .match(pair('outsider', 'creator-only'));
        expect(handedOver.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
        const removed = await table()
          .delete()
          .match(pair('confirmed-player', 'keeper-only'))
          .select('follower_id');
        expect(removed).toMatchObject({ error: null, data: [] });

        // Action は操作した本人のフォローとして扱うので、ほかの人のフォローは消えない
        await as('outsider', () => setFollowAction(idOf('keeper-only'), false));
        await as('outsider', () =>
          removeFollowerAction(idOf('confirmed-player')),
        );
        expect(await read()).toEqual(initial);
        completeIntegrationCheck(evidence, SET_FOLLOW, 'rls');
        completeIntegrationCheck(evidence, REMOVE_FOLLOWER, 'rls');
      });
    },
  );

  for (const variant of ['anonymous', 'outsider'] as const)
    test(
      `2人のほかの利用者には、フォローしていることがどの経路でも読めない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'user-follow-private',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withFollows(context, variant, async (fixture, evidence) => {
          const { idOf, pair, follow, as } = helpersOf(fixture);
          const relation = pair('confirmed-player', 'keeper-only');
          await follow('confirmed-player', 'keeper-only');
          const readAs = (actor: Actor) =>
            fixture.actors[actor].client
              .from('user_follows')
              .select('follower_id, followee_id')
              .match(relation);
          const embedAs = (actor: Actor) =>
            fixture.actors[actor].client
              .from('users')
              .select(
                'followed:user_follows!user_follows_followee_id_fkey(follower_id)',
              )
              .eq('user_id', idOf('keeper-only'));

          // 本人たちには読める。読めないことが、フォローが無いためではないと確かめる
          for (const person of ['confirmed-player', 'keeper-only'] as const) {
            expect((await readAs(person)).data).toEqual([relation]);
            expect((await embedAs(person)).data).toEqual([
              { followed: [{ follower_id: relation.follower_id }] },
            ]);
          }

          const direct = await readAs(variant);
          expect(direct.data ?? []).toEqual([]);
          const embedded = await embedAs(variant);
          expect(
            (embedded.data ?? []).flatMap(({ followed }) => followed),
          ).toEqual([]);
          for (const person of ['confirmed-player', 'keeper-only'] as const) {
            const view = await as(variant, () =>
              getUserViewModel(`@${fixtureUserName(idOf(person))}`),
            );
            if (!view.success) throw view.error;
            expect(view.data?.follow).toEqual({
              type: 'other',
              isLoggedIn: variant !== 'anonymous',
              isFollowing: false,
            });
          }
          completeIntegrationCheck(evidence, PAGE, 'authorization');
        });
      },
    );

  test(
    '同じ利用者を同時に2回フォローしても1件だけになり、もう同じ状態の操作は何も変えずに成功する',
    {
      meta: {
        ledger: {
          caseId: 'user-follow-unique',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withFollows(
        context,
        'confirmed-player',
        async (fixture, evidence) => {
          const { idOf, pair, read, as } = helpersOf(fixture);
          const relation = pair('confirmed-player', 'keeper-only');

          expect(
            await as('confirmed-player', () =>
              Promise.all([
                setFollowAction(idOf('keeper-only'), true),
                setFollowAction(idOf('keeper-only'), true),
              ]),
            ),
          ).toEqual([SAVED, SAVED]);
          expect(await read()).toEqual([relation]);

          for (const client of [
            fixture.actors['confirmed-player'].client,
            createIntegrationAdminClient(),
          ]) {
            const { error } = await client
              .from('user_follows')
              .insert(relation);
            expect(error?.code).toBe(UNIQUE_VIOLATION);
          }
          expect(await read()).toEqual([relation]);

          // もう同じ状態でも、何も変えずに成功する
          for (const isFollowing of [true, false, false]) {
            expect(
              await as('confirmed-player', () =>
                setFollowAction(idOf('keeper-only'), isFollowing),
              ),
            ).toEqual(SAVED);
            expect(await read()).toEqual(isFollowing ? [relation] : []);
          }
          expect(
            await as('confirmed-player', () =>
              removeFollowerAction(idOf('keeper-only')),
            ),
          ).toEqual(SAVED);
          expect(await read()).toEqual([]);
          completeIntegrationCheck(evidence, SET_FOLLOW, 'persist');
          completeIntegrationCheck(evidence, REMOVE_FOLLOWER, 'persist');
        },
      );
    },
  );

  test(
    '自分自身といない利用者へのフォローは、どの経路からも作れない',
    {
      meta: {
        ledger: {
          caseId: 'user-follow-invalid-target',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withFollows(
        context,
        'confirmed-player',
        async (fixture, evidence) => {
          const { idOf, pair, read, as } = helpersOf(fixture);
          vi.mocked(revalidatePath).mockClear();
          for (const target of [idOf('confirmed-player'), ulid(), '../home'])
            expect(
              await as('confirmed-player', () => setFollowAction(target, true)),
            ).toEqual(FOLLOW_FAILED);
          for (const client of [
            fixture.actors['confirmed-player'].client,
            createIntegrationAdminClient(),
          ]) {
            const { error } = await client
              .from('user_follows')
              .insert(pair('confirmed-player', 'confirmed-player'));
            expect(error?.code).toBe(CHECK_VIOLATION);
          }
          expect(await read()).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, SET_FOLLOW, 'validation');
        },
      );
    },
  );
});
