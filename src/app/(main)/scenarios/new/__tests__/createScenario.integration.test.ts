import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import {
  type ScenarioSeed,
  SEARCH_SYSTEMS,
} from '../../../../../../e2e/fixtures/scenarioSearch';
import { createScenarioAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { POST } from '@/app/api/upload/route';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { ScenarioFormValues } from '../_components/schema';

// 画像の保存先（Cloudflare R2）は手元に無いので、保存の呼び出しだけを受ける。
const { put } = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({ env: { SCENARIO_IMAGES: { put } } }),
}));

const CREATE =
  'action:src/app/(main)/scenarios/new/actions.ts#createScenarioAction';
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

/** 作られていないことまで見るため、RLS を通さずに全件を登録順に読む。 */
const readScenarios = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('scenarios')
    .select('*, scenario_tags(tag_id)')
    .order('scenario_id')
    .order('tag_id', { referencedTable: 'scenario_tags' });
  if (!isNil(error) || isNil(data))
    throw new Error('シナリオの行を読み取れませんでした');
  return data;
};

/** 登録の操作を実行し、増えたシナリオを返す。途中で失敗しても消せるよう、増えた行は必ず記録する。 */
const register = async (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: 'anonymous' | 'creator-only',
  values: Partial<ScenarioFormValues> = {},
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
  const result = await withIntegrationRequest(
    actors[actor],
    journal.ownerTag,
    () => createScenarioAction({ ...REQUIRED_ONLY, ...values }),
  ).finally(async () => {
    created = await own();
  });
  return { result, created };
};

const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const IMAGE = new File([PNG_SIGNATURE], 'cover.png', { type: 'image/png' });

/** 利用者の cookie で、画像のアップロードの Route Handler を呼ぶ。 */
const upload = (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  actor: 'anonymous' | 'creator-only',
  file = IMAGE,
) => {
  const body = new FormData();
  body.append('file', file);
  return withIntegrationRequest(actors[actor], journal.ownerTag, () =>
    POST(
      new NextRequest('http://127.0.0.1/api/upload', { method: 'POST', body }),
    ),
  );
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
          expect(minimal.result).toEqual({
            success: true,
            data: { scenarioId: minimal.created[0]?.scenario_id },
          });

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

          put.mockClear();
          const rejected = await upload(fixture, 'anonymous');
          expect(rejected.status).toBe(401);
          expect(await rejected.json()).toEqual({
            error: 'ログインが必要です',
          });
          expect(put).not.toHaveBeenCalled();
          // 同じ画像は、ログインしていれば保存される。
          expect((await upload(fixture, 'creator-only')).status).toBe(200);
          expect(put).toHaveBeenCalledTimes(1);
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
          put.mockClear();
          const saved = await upload(fixture, 'creator-only');
          expect(saved.status).toBe(200);
          const { url, key } = z
            .object({ url: z.url(), key: z.string() })
            .parse(await saved.json());
          expect(key).toMatch(/^scenarios\/.+\.png$/);
          expect(new URL(url).pathname).toBe(`/${key}`);
          expect(put).toHaveBeenCalledExactlyOnceWith(
            key,
            await IMAGE.arrayBuffer(),
            { httpMetadata: { contentType: 'image/png' } },
          );
          completeIntegrationCheck(evidence, UPLOAD, 'persist');

          put.mockClear();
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
            expect((await upload(fixture, 'creator-only', file)).status).toBe(
              400,
            );
          expect(put).not.toHaveBeenCalled();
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
          const sameName = await register(fixture, 'creator-only', { name });
          expect(sameName).toEqual({
            result: {
              success: false,
              error: {
                message: '同じシステムに同名のシナリオが既に登録されています',
              },
            },
            created: [],
          });
          const sameUrl = await register(fixture, 'creator-only', {
            distributeUrl,
          });
          expect(sameUrl).toEqual({
            result: {
              success: false,
              error: { message: 'この配布URLのシナリオは既に登録されています' },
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
        async ({ actors, search }, evidence) => {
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
          expect(await readScenarios()).toEqual(before);
          completeIntegrationCheck(evidence, CREATE, 'rls');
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
