import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  type ScenarioSeed,
  SEARCH_SYSTEMS,
} from '../../../../../../e2e/fixtures/scenarioSearch';
import { createScenarioAction } from '../actions';

import { storedObjects } from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  PNG_SIGNATURE,
  readScenarios,
  uploadCover,
  uploadImage,
} from '@/__tests__/helpers/integrationScenario';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { ScenarioFormValues } from '../_components/schema';

const CREATE =
  'action:src/app/(main)/scenarios/new/actions.ts#createScenarioAction';
const CREATE_RPC = 'rpc:create_scenario';
const UPLOAD = 'api:src/app/api/upload/route.ts#POST';

const REGISTERED = {
  name: '登録済みのシナリオ',
  distribute_url: 'https://example.com/registered',
  tags: ['探索', '推理'],
} satisfies ScenarioSeed;

/** 必須の3つだけを入れた入力。 */
const REQUIRED_ONLY: ScenarioFormValues = {
  name: '新しいシナリオ',
  scenarioSystemId: SEARCH_SYSTEMS.a.systemId,
  handoutType: 'NONE',
  author: undefined,
  description: undefined,
  scenarioImageUrl: undefined,
  distributeUrl: undefined,
  tagIds: [],
};

/** 処理を実行し、増えたシナリオを返す。途中で失敗しても消せるよう、増えた行は必ず記録する。 */
const collectCreated = async <T>(
  { actors, journal }: ScenarioSearchIntegrationFixture,
  run: () => Promise<T>,
) => {
  const before = new Set(
    (await readScenarios()).map(({ scenario_id }) => scenario_id),
  );
  const createdBy = actors['creator-only'].identity.appUserId;
  const own = async () => {
    const created = (await readScenarios()).filter(
      ({ scenario_id }) => !before.has(scenario_id),
    );
    for (const { scenario_id: scenarioId, scenario_tags: tags } of created)
      for (const resource of [
        { kind: 'scenarios', id: scenarioId, createdBy } as const,
        ...tags.map(
          ({ tag_id: tagId }) =>
            ({ kind: 'scenario_tags', scenarioId, tagId }) as const,
        ),
      ]) {
        await journal.reserve(resource);
        await journal.record(resource);
      }
    return created;
  };
  let created: Awaited<ReturnType<typeof own>> = [];
  const result = await run().finally(async () => {
    created = await own();
  });
  return { result, created };
};

/** 登録の操作を実行し、増えたシナリオを返す。 */
const register = (
  fixture: ScenarioSearchIntegrationFixture,
  actor: 'anonymous' | 'creator-only',
  values: Partial<ScenarioFormValues> = {},
  scenarioId = ulid(),
) =>
  collectCreated(fixture, () =>
    withIntegrationRequest(
      fixture.actors[actor],
      fixture.journal.ownerTag,
      () => createScenarioAction(scenarioId, { ...REQUIRED_ONLY, ...values }),
    ),
  );

/** 画面を通さずに、登録の RPC を直接呼ぶ。 */
const callCreateScenario = (
  { actors }: ScenarioSearchIntegrationFixture,
  actor: 'anonymous' | 'creator-only',
  name: string,
) =>
  actors[actor].client.rpc('create_scenario', {
    p_scenario_id: ulid(),
    p_name: name,
    p_scenario_system_id: SEARCH_SYSTEMS.a.systemId,
    p_handout_type: 'NONE',
  });

const SAVE_FAILED = {
  success: false,
  error: { message: 'シナリオを登録できませんでした' },
};
const LIMIT_REACHED = {
  success: false,
  error: {
    message:
      'いまはこれ以上シナリオを登録できません。1時間たつと、また登録できます。',
  },
};

/** 登録済みのシナリオの登録日時を、今から何分か前にそろえる。 */
const setMinutesAgo = async (ids: readonly string[], minutes: number) => {
  const { error } = await createIntegrationAdminClient()
    .from('scenarios')
    .update({
      created_at: new Date(Date.now() - minutes * 60_000).toISOString(),
    })
    .in('scenario_id', ids);
  if (!isNil(error)) throw new Error('登録日時をそろえられませんでした');
};

describe.sequential('シナリオの登録', () => {
  test(
    '必須の項目だけでも、すべての項目を入れても、操作した利用者のシナリオとして保存する',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-saves',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const createdBy = fixture.actors['creator-only'].identity.appUserId;

          const minimal = await register(fixture, 'creator-only');
          expect(minimal.created).toEqual([
            expect.objectContaining({
              name: '新しいシナリオ',
              scenario_system_id: SEARCH_SYSTEMS.a.systemId,
              handout_type: 'NONE',
              author: null,
              description: null,
              min_player: null,
              max_player: null,
              min_playtime: null,
              max_playtime: null,
              scenario_image_url: null,
              distribute_url: null,
              created_by_id: createdBy,
              scenario_tags: [],
            }),
          ]);
          expect(minimal.result).toEqual({ success: true, data: undefined });

          // 応答が届かずに同じ ID で送り直しても、成功を返し、2件目は作らない。
          const beforeResend = await readScenarios();
          const sentId = minimal.created[0]?.scenario_id ?? '';
          expect(await register(fixture, 'creator-only', {}, sentId)).toEqual({
            result: { success: true, data: undefined },
            created: [],
          });
          expect(await readScenarios()).toEqual(beforeResend);

          const tagIds = fixture.search.tags.map(({ tagId }) => tagId);
          expect(tagIds).toHaveLength(2);
          const full = await register(fixture, 'creator-only', {
            name: '深海より還る声',
            scenarioSystemId: SEARCH_SYSTEMS.b.systemId,
            handoutType: 'SECRET',
            author: '潮見',
            description: '港町の事件\n夜の海へ',
            minPlayer: 3,
            maxPlayer: 4,
            minPlaytime: 180,
            maxPlaytime: 300,
            scenarioImageUrl: 'https://example.com/cover.jpg',
            distributeUrl: 'https://example.com/deep-sea',
            tagIds,
          });
          expect(full.result.success).toBe(true);
          expect(full.created).toEqual([
            expect.objectContaining({
              name: '深海より還る声',
              scenario_system_id: SEARCH_SYSTEMS.b.systemId,
              handout_type: 'SECRET',
              author: '潮見',
              description: '港町の事件\n夜の海へ',
              min_player: 3,
              max_player: 4,
              min_playtime: 180,
              max_playtime: 300,
              scenario_image_url: 'https://example.com/cover.jpg',
              distribute_url: 'https://example.com/deep-sea',
              created_by_id: createdBy,
            }),
          ]);
          expect(
            full.created[0]?.scenario_tags.map(({ tag_id }) => tag_id).sort(),
          ).toEqual([...tagIds].sort());
          completeIntegrationCheck(evidence, CREATE, 'persist');
          completeIntegrationCheck(evidence, CREATE_RPC, 'persist');
        },
      );
    },
  );

  test(
    'タグの保存に失敗すると、シナリオも作らない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-atomic',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const { tagId } = fixture.search.tag('探索');
          const before = await readScenarios();
          expect(
            await register(fixture, 'creator-only', {
              tagIds: [tagId, ulid()],
            }),
          ).toEqual({ result: SAVE_FAILED, created: [] });
          expect(await readScenarios()).toEqual(before);

          // 失敗の原因を除けば、同じ入力で登録できる。
          const { created } = await register(fixture, 'creator-only', {
            tagIds: [tagId],
          });
          expect(created).toEqual([
            expect.objectContaining({ scenario_tags: [{ tag_id: tagId }] }),
          ]);

          // 同じ ID でもう一度呼んでも、2件目は作られず、タグも増えない。
          const saved = await readScenarios();
          const { error } = await fixture.actors['creator-only'].client.rpc(
            'create_scenario',
            {
              p_scenario_id: created[0]?.scenario_id ?? '',
              p_name: '同じ ID のシナリオ',
              p_scenario_system_id: SEARCH_SYSTEMS.a.systemId,
              p_handout_type: 'NONE',
              p_tag_ids: [tagId],
            },
          );
          expect(error?.code).toBe('23505');
          expect(await readScenarios()).toEqual(saved);
          completeIntegrationCheck(evidence, CREATE_RPC, 'atomicity');
        },
      );
    },
  );

  test(
    '直近1時間に作ったシナリオが5件になると、作れなかった操作は数えずに、次の登録から拒否する',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-limit',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        Array.from({ length: 8 }, (_, index) => ({
          name: `前に登録したシナリオ${index}`,
        })),
        async (fixture, evidence) => {
          const ids = [...fixture.search.nameById.keys()];
          await setMinutesAgo(ids.slice(0, 5), 61);
          await setMinutesAgo(ids.slice(5), 59);

          // 入力の誤り・重複・保存の失敗を、残りの2件より多く重ねる。
          for (const values of [
            { name: ' ' },
            { name: '前に登録したシナリオ0' },
            { tagIds: [ulid()] },
          ]) {
            const failed = await register(fixture, 'creator-only', values);
            expect(failed.result.success).toBe(false);
            expect(failed.created).toEqual([]);
          }
          const fourth = await register(fixture, 'creator-only', {
            name: '4件目',
          });
          expect(fourth.result.success).toBe(true);
          expect(fourth.created).toHaveLength(1);

          // 同時に送っても、残りの1件だけが作られる。
          const together = await collectCreated(fixture, () =>
            Promise.all(
              ['同時1', '同時2', '同時3'].map((name) =>
                callCreateScenario(fixture, 'creator-only', name),
              ),
            ),
          );
          expect(
            together.result.map(({ error }) => error?.code ?? 'saved').sort(),
          ).toEqual(['PT429', 'PT429', 'saved']);
          expect(together.created).toHaveLength(1);

          expect(
            await register(fixture, 'creator-only', { name: '6件目' }),
          ).toEqual({ result: LIMIT_REACHED, created: [] });
          // 上限の最後の1件を送り直したときは、登録済みなので成功にする。
          expect(
            await register(
              fixture,
              'creator-only',
              { name: '4件目' },
              fourth.created[0]?.scenario_id,
            ),
          ).toEqual({
            result: { success: true, data: undefined },
            created: [],
          });
          completeIntegrationCheck(evidence, CREATE, 'validation');

          // 登録日時を古く書いて表に直接足しても、上限は変わらない。
          const direct = await fixture.actors['creator-only'].client
            .from('scenarios')
            .insert({
              scenario_id: ulid(),
              name: '直接足すシナリオ',
              scenario_system_id: SEARCH_SYSTEMS.a.systemId,
              created_by_id: fixture.actors['creator-only'].identity.appUserId,
              created_at: '2020-01-01T00:00:00+00:00',
            });
          expect(direct.error?.code).toBe('PT429');
          completeIntegrationCheck(evidence, CREATE, 'rls');

          await setMinutesAgo(ids.slice(5, 6), 61);
          const later = await register(fixture, 'creator-only', {
            name: '1件が1時間より前になってからの登録',
          });
          expect(later.result.success).toBe(true);
          expect(later.created).toHaveLength(1);
        },
      );
    },
  );

  test(
    '運営は、直近1時間に5件作っていても登録できる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-limit-moderator',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        Array.from({ length: 5 }, (_, index) => ({
          name: `運営が登録したシナリオ${index}`,
        })),
        async (fixture, evidence) => {
          await setMinutesAgo([...fixture.search.nameById.keys()], 1);
          expect(await register(fixture, 'creator-only')).toEqual({
            result: LIMIT_REACHED,
            created: [],
          });

          const { error } = await createIntegrationAdminClient()
            .from('users')
            .update({ role: 'MODERATOR' })
            .eq('user_id', fixture.actors['creator-only'].identity.appUserId);
          expect(error).toBeNull();
          const { result, created } = await register(fixture, 'creator-only');
          expect(result.success).toBe(true);
          expect(created).toHaveLength(1);
          completeIntegrationCheck(evidence, CREATE, 'validation');
        },
      );
    },
  );

  test(
    '未ログインの登録と画像のアップロードを拒否し、何も保存しない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const { result, created } = await register(fixture, 'anonymous');
          expect(result).toEqual({
            success: false,
            error: { reason: 'unauthenticated', message: 'ログインが必要です' },
          });
          expect(created).toEqual([]);
          completeIntegrationCheck(evidence, CREATE, 'authorization');

          const direct = await collectCreated(fixture, async () =>
            callCreateScenario(fixture, 'anonymous', '未ログインのシナリオ'),
          );
          expect(direct.result.error?.code).toBe('42501');
          expect(direct.created).toEqual([]);
          completeIntegrationCheck(evidence, CREATE_RPC, 'authorization');

          const rejected = await uploadImage(fixture, 'anonymous');
          expect(rejected.status).toBe(401);
          expect(await rejected.json()).toEqual({
            error: 'ログインが必要です',
          });
          expect(storedObjects()).toEqual([]);
          // 同じ画像は、ログインしていれば保存される。
          expect((await uploadImage(fixture, 'creator-only')).status).toBe(200);
          expect(storedObjects()).toHaveLength(1);
          completeIntegrationCheck(evidence, UPLOAD, 'authorization');
        },
      );
    },
  );

  test(
    '画像を保存して公開の URL を返し、対応していないファイルは保存しない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-image-upload',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const { url, key } = await uploadCover(fixture, 'creator-only');
          expect(key).toMatch(/^scenarios\/.+\.png$/);
          expect(new URL(url).pathname).toBe(`/${key}`);
          const saved = [
            { key, body: PNG_SIGNATURE, contentType: 'image/png' },
          ];
          expect(storedObjects()).toEqual(saved);
          completeIntegrationCheck(evidence, UPLOAD, 'persist');

          for (const file of [
            new File(['<svg/>'], 'cover.svg', { type: 'image/svg+xml' }),
            new File(['plain text'], 'cover.png', { type: 'image/png' }),
            new File(
              [PNG_SIGNATURE, new Uint8Array(5 * 1024 * 1024)],
              'cover.png',
              {
                type: 'image/png',
              },
            ),
          ])
            expect(
              (await uploadImage(fixture, 'creator-only', file)).status,
            ).toBe(400);
          expect(storedObjects()).toEqual(saved);
          completeIntegrationCheck(evidence, UPLOAD, 'validation');
        },
      );
    },
  );

  test(
    '同じシステムの同じ名前と、同じ配布URLのシナリオは登録できない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-duplicate',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const { name, distribute_url: distributeUrl } = REGISTERED;
          const [registered] = fixture.search.nameById.keys();
          const sameName = await register(fixture, 'creator-only', { name });
          expect(sameName).toEqual({
            result: {
              success: false,
              error: {
                message: '同じシステムに同名のシナリオが既に登録されています',
                duplicate: { field: 'name', scenarioId: registered },
              },
            },
            created: [],
          });
          // 末尾の / の有無だけが違うURLも、同じ配布URLとして扱う。
          for (const url of [distributeUrl, `${distributeUrl}/`])
            expect(
              await register(fixture, 'creator-only', { distributeUrl: url }),
            ).toEqual({
              result: {
                success: false,
                error: {
                  message: 'この配布URLのシナリオは既に登録されています',
                  duplicate: { field: 'distributeUrl', scenarioId: registered },
                },
              },
              created: [],
            });

          // 名前が同じでも、システムが違えば登録できる。
          const otherSystem = await register(fixture, 'creator-only', {
            name,
            scenarioSystemId: SEARCH_SYSTEMS.b.systemId,
            distributeUrl: 'https://example.com/another',
          });
          expect(otherSystem.result.success).toBe(true);
          expect(otherSystem.created).toHaveLength(1);
          completeIntegrationCheck(evidence, CREATE, 'validation');
        },
      );
    },
  );

  test(
    '登録に失敗すると、そのためにアップロードした画像だけを消す',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-unused-upload',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const used = await uploadCover(fixture, 'creator-only');
          const saved = await register(fixture, 'creator-only', {
            scenarioImageUrl: used.url,
          });
          expect(saved.result.success).toBe(true);

          // 入力の誤り・重複・DB の失敗のどれでも消す。
          for (const values of [
            { name: ' ' },
            { name: REGISTERED.name },
            { name: '別のシナリオ', tagIds: [ulid()] },
          ]) {
            const { url } = await uploadCover(fixture, 'creator-only');
            expect(storedObjects()).toHaveLength(2);
            const failed = await register(fixture, 'creator-only', {
              ...values,
              scenarioImageUrl: url,
            });
            expect(failed.result.success).toBe(false);
            expect(storedObjects().map(({ key }) => key)).toEqual([used.key]);
          }

          // 失敗した登録が、ほかのシナリオの画像を指していても消さない。
          await register(fixture, 'creator-only', {
            name: ' ',
            scenarioImageUrl: used.url,
          });
          expect(storedObjects().map(({ key }) => key)).toEqual([used.key]);
          completeIntegrationCheck(evidence, CREATE, 'validation');
        },
      );
    },
  );

  test(
    'DB を直接呼んでも、ほかの利用者のシナリオを作れず、ほかの利用者のシナリオにタグを付けられない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-direct-write',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        [REGISTERED, { name: 'タグの無いシナリオ' }],
        async ({ actors, search, journal }, evidence) => {
          const before = await readScenarios();
          const target = [...search.nameById].find(
            ([, name]) => name === 'タグの無いシナリオ',
          )?.[0];
          if (isNil(target)) throw new Error('対象のシナリオがありません');

          for (const { client } of [actors.outsider, actors.anonymous]) {
            for (const createdBy of [
              actors['creator-only'].identity.appUserId,
              null,
            ]) {
              const { error } = await client.from('scenarios').insert({
                scenario_id: ulid(),
                name: 'なりすましのシナリオ',
                scenario_system_id: SEARCH_SYSTEMS.a.systemId,
                created_by_id: createdBy,
                source_type: 'manual',
              });
              expect(error?.code).toBe('42501');
            }
            const { error } = await client.from('scenario_tags').insert({
              scenario_id: target,
              tag_id: search.tag('探索').tagId,
            });
            expect(error?.code).toBe('42501');
          }
          // ほかの利用者のシナリオと ID が重なったら、成功にせず、重なったことを返す。
          expect(
            await withIntegrationRequest(
              actors.outsider,
              journal.ownerTag,
              () => createScenarioAction(target, REQUIRED_ONLY),
            ),
          ).toMatchObject({ success: false, error: { isIdTaken: true } });
          expect(await readScenarios()).toEqual(before);
          completeIntegrationCheck(evidence, CREATE, 'rls');
          completeIntegrationCheck(evidence, CREATE_RPC, 'rls');
        },
      );
    },
  );

  test(
    '登録者を削除しても、登録したシナリオは登録者の無い状態で残る',
    {
      meta: {
        ledger: {
          caseId: 'scenario-create-creator-deleted',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [REGISTERED],
        async (fixture, evidence) => {
          const { created } = await register(fixture, 'creator-only');
          expect(created).toHaveLength(1);
          const before = await readScenarios();
          const createdBy = fixture.actors['creator-only'].identity.appUserId;
          const own = before.filter((row) => row.created_by_id === createdBy);
          expect(own).toHaveLength(2);

          const admin = createIntegrationAdminClient();
          const { error } = await admin
            .from('users')
            .delete()
            .eq('user_id', createdBy);
          expect(error).toBeNull();
          try {
            expect(await readScenarios()).toEqual(
              before.map((row) =>
                own.includes(row) ? { ...row, created_by_id: null } : row,
              ),
            );
          } finally {
            // 登録者の無い行は所有を照合できず後始末で残るので、ここで消す。
            await admin
              .from('scenarios')
              .delete()
              .in(
                'scenario_id',
                own.map(({ scenario_id }) => scenario_id),
              );
          }
          completeIntegrationCheck(evidence, CREATE, 'persist');
        },
      );
    },
  );
});
