import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  type ScenarioSeed,
  SEARCH_SYSTEMS,
} from '../../../../../../../e2e/fixtures/scenarioSearch';
import { updateScenarioAction } from '../actions';

import { storedObjects } from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  readScenarios,
  uploadCover,
} from '@/__tests__/helpers/integrationScenario';
import { becomeModerator } from '@/__tests__/helpers/scenarioDetailIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { ScenarioUpdateInput } from '../../../interface';

const UPDATE =
  'action:src/app/(main)/scenarios/[id]/edit/actions.ts#updateScenarioAction';
const UPDATE_RPC = 'rpc:update_scenario';

/** fixture のシナリオは creator-only が登録したものになる。 */
const TARGET = {
  name: '間違えて登録したシナリオ',
  author: '潮見',
  min_player: 3,
  max_player: 4,
  min_playtime: 180,
  max_playtime: 300,
  distribute_url: 'https://example.com/target',
  tags: ['探索', '推理'],
} satisfies ScenarioSeed;
const OTHER = {
  name: 'ほかのシナリオ',
  distribute_url: 'https://example.com/other',
} satisfies ScenarioSeed;
/** 準備で TARGET と同じ名前に変える。fixture は同じ名前のシナリオを作れない。 */
const OTHER_SYSTEM = {
  name: '別のシステムのシナリオ',
  system: 'b',
} satisfies ScenarioSeed;

type Actor = keyof ScenarioSearchIntegrationFixture['actors'];

/** TARGET から、名前だけを直した入力。 */
const RENAMED: ScenarioUpdateInput = {
  keepsImage: false,
  name: '直したシナリオ',
  scenarioSystemId: SEARCH_SYSTEMS.a.systemId,
  handoutType: 'NONE',
  author: TARGET.author,
  description: undefined,
  minPlayer: TARGET.min_player,
  maxPlayer: TARGET.max_player,
  minPlaytime: TARGET.min_playtime,
  maxPlaytime: TARGET.max_playtime,
  scenarioImageUrl: undefined,
  distributeUrl: TARGET.distribute_url,
  tagIds: [],
};

const idOf = (
  { search }: ScenarioSearchIntegrationFixture,
  scenarioName: string,
) => {
  const id = [...search.nameById].find(
    ([, name]) => name === scenarioName,
  )?.[0];
  if (isNil(id)) throw new Error(`シナリオがありません: ${scenarioName}`);
  return id;
};

/** 編集の操作を実行する。 */
const edit = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  scenarioId: string,
  values: Partial<ScenarioUpdateInput> = {},
) =>
  withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    updateScenarioAction(scenarioId, { ...RENAMED, ...values }),
  );

/** 画面を通さずに、編集の RPC を直接呼ぶ。 */
const callUpdateScenario = (
  { actors }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  scenarioId: string,
) =>
  actors[actor].client.rpc('update_scenario', {
    p_scenario_id: scenarioId,
    p_name: '書き換えた名前',
    p_scenario_system_id: SEARCH_SYSTEMS.a.systemId,
    p_handout_type: 'NONE',
  });

/** テストの準備として、権限を通さずにシナリオの列を書き換える。 */
const prepare = async (
  scenarioId: string,
  values: {
    created_by_id?: string | null;
    scenario_image_url?: string;
    distribute_url?: string;
    name?: string;
    updated_at?: string;
  },
) => {
  const { error } = await createIntegrationAdminClient()
    .from('scenarios')
    .update(values)
    .eq('scenario_id', scenarioId);
  if (!isNil(error)) throw new Error('シナリオを準備できませんでした');
};

const rowOf = async (scenarioId: string) => {
  const row = (await readScenarios()).find(
    ({ scenario_id }) => scenario_id === scenarioId,
  );
  if (isNil(row)) throw new Error('シナリオの行がありません');
  return row;
};

const toKey = ({ key }: { key: string }) => key;

/** DB の日時は UTC で、時差の表記が無い。 */
const minutesSince = (timestamp: string) =>
  Math.abs(Date.now() - Date.parse(`${timestamp}Z`)) / 60_000;

const DENIED = [
  {
    actor: 'anonymous',
    error: { reason: 'unauthenticated', message: 'ログインが必要です' },
  },
  { actor: 'outsider', error: { message: 'この操作を行う権限がありません' } },
] as const;

describe.sequential('シナリオの編集', () => {
  test(
    '登録者が保存すると、すべての項目とタグが置き換わり、空にした項目は値が無くなる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-edit-saves',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [TARGET, { ...OTHER, tags: ['ホラー'] }],
        async (fixture, evidence) => {
          const id = idOf(fixture, TARGET.name);
          const otherId = idOf(fixture, OTHER.name);
          await prepare(id, { updated_at: '2026-01-01T00:00:00' });
          const before = await rowOf(id);
          const other = await rowOf(otherId);
          const tagIds = ['推理', 'ホラー'].map(
            (name) => fixture.search.tag(name).tagId,
          );
          // 増えるタグの紐付けも、途中で失敗したときに消せるように記録する。
          const added = {
            kind: 'scenario_tags',
            scenarioId: id,
            tagId: fixture.search.tag('ホラー').tagId,
          } as const;
          await fixture.journal.reserve(added);
          await fixture.journal.record(added);

          expect(
            await edit(fixture, 'creator-only', id, {
              name: '深海より還る声',
              scenarioSystemId: SEARCH_SYSTEMS.b.systemId,
              handoutType: 'SECRET',
              author: '港',
              description: '港町の事件\n夜の海へ',
              minPlayer: 1,
              maxPlayer: 2,
              minPlaytime: 60,
              maxPlaytime: 90,
              scenarioImageUrl: 'https://example.com/cover.jpg',
              distributeUrl: 'https://example.com/deep-sea/',
              tagIds,
            }),
          ).toEqual({ success: true, data: { scenarioId: id } });
          const saved = await rowOf(id);
          expect(saved).toEqual({
            ...before,
            name: '深海より還る声',
            scenario_system_id: SEARCH_SYSTEMS.b.systemId,
            handout_type: 'SECRET',
            author: '港',
            description: '港町の事件\n夜の海へ',
            min_player: 1,
            max_player: 2,
            min_playtime: 60,
            max_playtime: 90,
            sort_playtime_asc: 60,
            sort_playtime_desc: 90,
            scenario_image_url: 'https://example.com/cover.jpg',
            distribute_url: 'https://example.com/deep-sea',
            updated_at: saved.updated_at,
            scenario_tags: [...tagIds].sort().map((tag_id) => ({ tag_id })),
          });
          expect(minutesSince(saved.updated_at)).toBeLessThan(5);
          // 同じタグが付いたほかのシナリオは変わらない。
          expect(await rowOf(otherId)).toEqual(other);

          expect(
            (
              await edit(fixture, 'creator-only', id, {
                author: undefined,
                minPlayer: undefined,
                maxPlayer: undefined,
                minPlaytime: undefined,
                maxPlaytime: undefined,
                distributeUrl: undefined,
              })
            ).success,
          ).toBe(true);
          expect(await rowOf(id)).toEqual(
            expect.objectContaining({
              name: RENAMED.name,
              author: null,
              description: null,
              min_player: null,
              max_player: null,
              min_playtime: null,
              max_playtime: null,
              scenario_image_url: null,
              distribute_url: null,
              scenario_tags: [],
            }),
          );
          completeIntegrationCheck(evidence, UPDATE, 'persist');
          completeIntegrationCheck(evidence, UPDATE_RPC, 'persist');
        },
      );
    },
  );

  test(
    '運営は、他人のシナリオと登録者の無いシナリオを、登録者と登録日時を変えずに編集できる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-edit-moderator',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        [TARGET],
        async (fixture, evidence) => {
          const id = idOf(fixture, TARGET.name);
          await prepare(id, { updated_at: '2026-01-01T00:00:00' });
          const before = await rowOf(id);
          expect(before.created_by_id).toBe(
            fixture.actors['creator-only'].identity.appUserId,
          );
          await becomeModerator(fixture, 'outsider');

          expect((await edit(fixture, 'outsider', id)).success).toBe(true);
          const edited = await rowOf(id);
          expect(edited).toEqual(
            expect.objectContaining({
              name: RENAMED.name,
              created_by_id: before.created_by_id,
              created_at: before.created_at,
            }),
          );
          expect(minutesSince(edited.updated_at)).toBeLessThan(5);

          // 登録者が無いままだと所有を照合できず後始末で残るので、終わったら戻す。
          await prepare(id, { created_by_id: null });
          try {
            const denied = await edit(fixture, 'creator-only', id, {
              name: '元の登録者が直した名前',
            });
            expect(denied).toEqual({
              success: false,
              error: { message: 'この操作を行う権限がありません' },
            });
            const direct = await callUpdateScenario(
              fixture,
              'creator-only',
              id,
            );
            expect(direct.error?.code).toBe('42501');
            expect((await rowOf(id)).name).toBe(RENAMED.name);

            const saved = await edit(fixture, 'outsider', id, {
              name: '運営が直した名前',
            });
            expect(saved.success).toBe(true);
            expect(await rowOf(id)).toEqual(
              expect.objectContaining({
                name: '運営が直した名前',
                created_by_id: null,
              }),
            );
          } finally {
            await prepare(id, { created_by_id: before.created_by_id });
          }
          completeIntegrationCheck(evidence, UPDATE, 'authorization');
          completeIntegrationCheck(evidence, UPDATE_RPC, 'authorization');
        },
      );
    },
  );

  for (const { actor, error } of DENIED)
    test(
      `登録者でも運営でもない利用者の編集を、DB を直接呼んだ場合も拒否する（${actor}）`,
      {
        meta: {
          ledger: {
            caseId: 'scenario-edit-denied',
            variant: actor,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor }],
          [TARGET],
          async (fixture, evidence) => {
            const id = idOf(fixture, TARGET.name);
            const before = await readScenarios();

            expect(await edit(fixture, actor, id)).toEqual({
              success: false,
              error,
            });
            expect(await readScenarios()).toEqual(before);
            completeIntegrationCheck(evidence, UPDATE, 'authorization');

            // 登録者でも、表は直接書き換えられない。
            for (const { client } of [
              fixture.actors[actor],
              fixture.actors['creator-only'],
            ]) {
              const updated = await client
                .from('scenarios')
                .update({ name: '書き換えた名前' })
                .eq('scenario_id', id);
              expect(updated.error?.code).toBe('42501');
              const untagged = await client
                .from('scenario_tags')
                .delete()
                .eq('scenario_id', id);
              expect(untagged.error?.code).toBe('42501');
            }
            expect(await readScenarios()).toEqual(before);
            completeIntegrationCheck(evidence, UPDATE, 'rls');
            completeIntegrationCheck(evidence, UPDATE_RPC, 'rls');

            const direct = await callUpdateScenario(fixture, actor, id);
            expect(direct.error?.code).toBe('42501');
            expect(await readScenarios()).toEqual(before);
            completeIntegrationCheck(evidence, UPDATE_RPC, 'authorization');
          },
        );
      },
    );

  test(
    'タグの保存に失敗すると、シナリオもタグも編集の前のまま変わらない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-edit-atomic',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [TARGET],
        async (fixture, evidence) => {
          const id = idOf(fixture, TARGET.name);
          const before = await readScenarios();
          const { tagId } = fixture.search.tag('探索');
          expect(
            await edit(fixture, 'creator-only', id, {
              tagIds: [tagId, ulid()],
            }),
          ).toEqual({
            success: false,
            error: { message: 'シナリオの更新に失敗しました' },
          });
          expect(await readScenarios()).toEqual(before);

          // 失敗の原因を除けば保存でき、同じ内容でもう一度保存しても、タグは増えない。
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const saved = await edit(fixture, 'creator-only', id, {
              tagIds: [tagId],
            });
            expect(saved.success).toBe(true);
            expect(await rowOf(id)).toEqual(
              expect.objectContaining({
                name: RENAMED.name,
                scenario_tags: [{ tag_id: tagId }],
              }),
            );
          }
          expect(await readScenarios()).toHaveLength(before.length);

          // 存在しないシナリオは、作らずに失敗を返す。
          const missing = ulid();
          expect((await edit(fixture, 'creator-only', missing)).success).toBe(
            false,
          );
          const direct = await callUpdateScenario(
            fixture,
            'creator-only',
            missing,
          );
          expect(direct.error?.code).toBe('P0002');
          expect(await readScenarios()).toHaveLength(before.length);
          completeIntegrationCheck(evidence, UPDATE, 'persist');
          completeIntegrationCheck(evidence, UPDATE_RPC, 'atomicity');
        },
      );
    },
  );

  test(
    'ほかのシナリオと重なる変更を拒否し、変えていない項目の重なりでは止めない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-edit-duplicate',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [TARGET, OTHER, OTHER_SYSTEM],
        async (fixture, evidence) => {
          const id = idOf(fixture, TARGET.name);
          const otherId = idOf(fixture, OTHER.name);
          const sameNameInB = idOf(fixture, OTHER_SYSTEM.name);
          await prepare(sameNameInB, { name: TARGET.name });
          const rows = await readScenarios();
          const nameError = (scenarioId: string) => ({
            success: false,
            error: {
              message: '同じシステムに同名のシナリオが既に登録されています',
              duplicate: { field: 'name', scenarioId },
            },
          });

          expect(
            await edit(fixture, 'creator-only', id, { name: OTHER.name }),
          ).toEqual(nameError(otherId));
          // 名前は同じまま、同じ名前のあるシステムに変える。
          expect(
            await edit(fixture, 'creator-only', id, {
              name: TARGET.name,
              scenarioSystemId: SEARCH_SYSTEMS.b.systemId,
            }),
          ).toEqual(nameError(sameNameInB));
          expect(
            await edit(fixture, 'creator-only', id, {
              distributeUrl: `${OTHER.distribute_url}/`,
            }),
          ).toEqual({
            success: false,
            error: {
              message: 'この配布URLのシナリオは既に登録されています',
              duplicate: { field: 'distributeUrl', scenarioId: otherId },
            },
          });
          expect(await readScenarios()).toEqual(rows);

          // 既に重なっているシナリオでも、ほかの項目は直せる。
          await prepare(otherId, {
            name: TARGET.name,
            distribute_url: TARGET.distribute_url,
          });
          const saved = await edit(fixture, 'creator-only', id, {
            name: TARGET.name,
            author: '港',
          });
          expect(saved.success).toBe(true);
          expect(await rowOf(id)).toEqual(
            expect.objectContaining({ name: TARGET.name, author: '港' }),
          );
          completeIntegrationCheck(evidence, UPDATE, 'validation');
        },
      );
    },
  );

  test(
    '使わなくなった前の画像と、保存に失敗した新しい画像だけを消す',
    {
      meta: {
        ledger: {
          caseId: 'scenario-edit-images',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        [TARGET, OTHER],
        async (fixture, evidence) => {
          const id = idOf(fixture, TARGET.name);
          const keys = () => storedObjects().map(({ key }) => key);
          const [shared, first, second, failed] = [
            await uploadCover(fixture, 'creator-only'),
            await uploadCover(fixture, 'creator-only'),
            await uploadCover(fixture, 'creator-only'),
            await uploadCover(fixture, 'creator-only'),
          ];
          for (const scenarioId of [id, idOf(fixture, OTHER.name)])
            await prepare(scenarioId, { scenario_image_url: shared.url });
          const save = async (
            scenarioImageUrl: string | undefined,
            values: Partial<ScenarioUpdateInput> = {},
          ) =>
            (
              await edit(fixture, 'creator-only', id, {
                ...values,
                scenarioImageUrl,
              })
            ).success;

          // ログインを確かめられなければ、誰の画像か分からないので、新しい画像も残す。
          expect(
            await edit(fixture, 'anonymous', id, {
              scenarioImageUrl: failed.url,
            }),
          ).toMatchObject({
            success: false,
            error: { reason: 'unauthenticated' },
          });
          expect(keys()).toEqual(
            [shared, first, second, failed].map(toKey).sort(),
          );

          // 失敗したら、新しい画像だけを消し、今の画像は残す。
          expect(await save(failed.url, { tagIds: [ulid()] })).toBe(false);
          expect(keys()).toEqual([shared, first, second].map(toKey).sort());
          expect(await save(shared.url, { name: ' ' })).toBe(false);
          expect(keys()).toContain(shared.key);

          // ほかのシナリオが使っている画像は、差し替えても残す。
          expect(await save(first.url)).toBe(true);
          expect(keys()).toEqual([shared, first, second].map(toKey).sort());
          // 画像を変えない保存では消さない。
          expect(await save(first.url)).toBe(true);
          expect(keys()).toContain(first.key);
          // 差し替えた前の画像は消える。
          expect(await save(second.url)).toBe(true);
          expect(keys()).toEqual([shared, second].map(toKey).sort());
          // 画面を開いたあとに差し替えられていても、画像を変えない保存では今の画像を残す。
          expect(await save(first.url, { keepsImage: true })).toBe(true);
          expect((await rowOf(id)).scenario_image_url).toBe(second.url);
          expect(keys()).toEqual([shared, second].map(toKey).sort());
          // 外したときも消える。
          expect(await save(undefined)).toBe(true);
          expect((await rowOf(id)).scenario_image_url).toBeNull();
          expect(keys()).toEqual([shared.key]);
          completeIntegrationCheck(evidence, UPDATE, 'persist');
        },
      );
    },
  );
});
