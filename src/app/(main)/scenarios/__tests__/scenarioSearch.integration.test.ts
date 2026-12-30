import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import {
  type ScenarioSeed,
  SEARCH_SYSTEMS,
} from '../../../../../e2e/fixtures/scenarioSearch';
import { buildScenarioSearchUrl } from '../listQuery';
import { DEFAULT_FILTER, scenarioCategories } from '../searchParams';
import { parseSearchQuery } from '../searchQuery';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { GET } from '@/app/api/scenarios/search/route';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { SearchResult, SortOption } from '../interface';
import type { FilterParams } from '../searchParams';

const SEARCH = 'api:src/app/api/scenarios/search/route.ts#GET';
const ORIGIN = 'http://127.0.0.1';

type Actor = keyof ScenarioSearchIntegrationFixture['actors'];

/** 検索 API を利用者の cookie で呼び、返ったシナリオの名前を返った順に並べる。 */
const request = async (
  { actors, search, journal }: ScenarioSearchIntegrationFixture,
  actor: Actor,
  url: string,
) => {
  const response = await withIntegrationRequest(
    actors[actor],
    journal.ownerTag,
    () => GET(new NextRequest(new URL(url, ORIGIN))),
  );
  expect(response.status).toBe(200);
  const body: SearchResult = await response.json();
  expect(body.totalCount).toBe(body.scenarios.length);
  return {
    names: body.scenarios.map(({ scenarioId, name }) => {
      expect(name).toBe(search.nameById.get(scenarioId));
      return name;
    }),
    totalCount: body.totalCount,
    categoryCounts: body.categoryCounts,
  };
};

/** 一覧と同じ関数で URL を組み立てて検索する。 */
const searchBy = (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Actor,
  filter: Partial<FilterParams>,
  sort: SortOption = 'newest',
) =>
  request(
    fixture,
    actor,
    buildScenarioSearchUrl({ ...DEFAULT_FILTER, ...filter }, sort, 0),
  );

/** 検索欄に入れた文字を、画面と同じ関数で条件に変えて検索する。 */
const searchByText = (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Actor,
  text: string,
) =>
  searchBy(
    fixture,
    actor,
    parseSearchQuery(text, {
      systems: Object.values(SEARCH_SYSTEMS),
      tags: fixture.search.tags,
    }),
  );

/** 並び順によらず、見つかったシナリオの名前の組を比べる。 */
const expectFound = (
  { names }: { names: readonly string[] },
  expected: readonly string[],
) => expect([...names].sort()).toEqual([...expected].sort());

/** RLS を通さず、登録されたシナリオの件数を数える。 */
const countRegisteredScenarios = async () => {
  const { count, error } = await createIntegrationAdminClient()
    .from('scenarios')
    .select('*', { count: 'exact' })
    .limit(0);
  if (!isNil(error) || isNil(count))
    throw new Error('登録されたシナリオの件数を数えられませんでした');
  return count;
};

describe.sequential('シナリオ検索 API の結果', () => {
  test(
    'シナリオ名と作者は文字を含むものに絞り、作者を除いても作者の無いシナリオは残る',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-names',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const seeds: ScenarioSeed[] = [
        { name: '星降る Tower の夜', author: '山田太郎' },
        { name: '沈む塔', author: '鈴木' },
        { name: '100%の館' },
      ];
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        seeds,
        async (fixture, evidence) => {
          const find = (text: string) =>
            searchByText(fixture, 'anonymous', text);
          expectFound(await find('tower'), ['星降る Tower の夜']);
          expectFound(await find('TOWER'), ['星降る Tower の夜']);
          expectFound(await find('の'), ['星降る Tower の夜', '100%の館']);
          // 記号は、何にでも当たる文字ではなくその文字として探す。
          expectFound(await find('%'), ['100%の館']);

          const byAuthor = (filter: Partial<FilterParams>) =>
            searchBy(fixture, 'anonymous', filter);
          expectFound(await byAuthor({ author: '田太' }), [
            '星降る Tower の夜',
          ]);
          expectFound(await byAuthor({ notAuthor: ['田太'] }), [
            '沈む塔',
            '100%の館',
          ]);
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '空白で区切った言葉は、順番や間の文字によらず、すべてをシナリオ名に含むものに絞る',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-words',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const seeds: ScenarioSeed[] = [
        { name: '霧に沈む館' },
        { name: '館と Mist と霧' },
        { name: '霧の町' },
        { name: '館の100%の夜' },
      ];
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        seeds,
        async (fixture, evidence) => {
          const find = (text: string) =>
            searchByText(fixture, 'anonymous', text);
          const both = ['霧に沈む館', '館と Mist と霧'];
          expectFound(await find('霧 館'), both);
          expectFound(await find('館 霧'), both);
          expectFound(await find('  霧　　館  '), both);
          expectFound(await find('霧 館 mist'), ['館と Mist と霧']);
          expectFound(await find('霧 塔'), []);
          // 除外の言葉と組み合わせても、残りの言葉をすべて含むものに絞る。
          expectFound(await find('霧 -mist 館'), ['霧に沈む館']);
          // 記号は、語ごとに分けてもその文字として探す。
          expectFound(await find('館 %'), ['館の100%の夜']);
          // 全角の空白が URL に直接書かれていても、語の区切りとして扱う。
          expectFound(
            await searchBy(fixture, 'anonymous', { q: '霧　館' }),
            both,
          );
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    'かなとカナ、全角と半角の違いを区別せずに、シナリオ名・作者・タグ・システムを探す',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-normalized',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const seeds: ScenarioSeed[] = [
        { name: 'クトゥルフの呼び声', author: 'やまだ', tags: ['ホラー'] },
        { name: 'くとぅるふ日和', author: 'ﾔﾏﾀﾞ', system: 'b' },
        { name: 'CoC 入門', author: 'ＳＡＴＯ', system: 'c' },
        { name: 'ＣｏＣ７版の館' },
        { name: '１００％の館' },
      ];
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        seeds,
        async (fixture, evidence) => {
          const find = (text: string) =>
            searchByText(fixture, 'anonymous', text);
          const cthulhu = ['クトゥルフの呼び声', 'くとぅるふ日和'];
          for (const text of ['くとぅるふ', 'クトゥルフ', 'ｸﾄｩﾙﾌ'])
            expectFound(await find(text), cthulhu);
          for (const text of ['ＣｏＣ', 'CoC', 'ｃｏｃ'])
            expectFound(await find(text), ['CoC 入門', 'ＣｏＣ７版の館']);
          // 語ごとに分けても、語の順番によらずそろえて比べる。
          expectFound(await find('館　COC7'), ['ＣｏＣ７版の館']);
          // 全角の記号も、何にでも当たる文字ではなくその文字として探す。
          expectFound(await find('％'), ['１００％の館']);
          expectFound(await find('100%'), ['１００％の館']);
          expectFound(await find('-くとぅるふ -100'), [
            'CoC 入門',
            'ＣｏＣ７版の館',
          ]);

          for (const text of ['author:ヤマダ', 'author:やまだ', 'author:ﾔﾏﾀﾞ'])
            expectFound(await find(text), cthulhu);
          expectFound(await find('author:sato'), ['CoC 入門']);
          expectFound(await find('-author:ヤマダ -author:sato'), [
            'ＣｏＣ７版の館',
            '１００％の館',
          ]);

          const horror = fixture.search
            .tag('ホラー')
            .name.replace('ホラー', 'ほらー');
          expectFound(await find(`tags:${horror}`), ['クトゥルフの呼び声']);
          const systemB = SEARCH_SYSTEMS.b.name.replace(
            'テストシステム',
            'てすとｼｽﾃﾑ',
          );
          expectFound(await find(`system:${systemB}`), ['くとぅるふ日和']);
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    'システムはどれか、タグはすべてに当てはまるものに絞り、除いたタグを持つものは外す',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-selections',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          { name: 'Aの探索', system: 'a', tags: ['探索'] },
          { name: 'Bの探索と戦闘', system: 'b', tags: ['探索', '戦闘'] },
          { name: 'Cの戦闘', system: 'c', tags: ['戦闘'] },
          { name: 'Aのタグなし', system: 'a' },
        ],
        async (fixture, evidence) => {
          const find = (filter: Partial<FilterParams>) =>
            searchBy(fixture, 'anonymous', filter);
          const explore = fixture.search.tag('探索').tagId;
          const battle = fixture.search.tag('戦闘').tagId;
          const { a, b } = SEARCH_SYSTEMS;

          expectFound(await find({ systems: [a.systemId, b.systemId] }), [
            'Aの探索',
            'Bの探索と戦闘',
            'Aのタグなし',
          ]);
          expectFound(await find({ tags: [explore, battle] }), [
            'Bの探索と戦闘',
          ]);
          // ほかの条件に当てはまっていても、除いたタグを1つ持てば外れる。
          expectFound(await find({ tags: [explore], notTags: [battle] }), [
            'Aの探索',
          ]);
          expectFound(await find({ notTags: [battle] }), [
            'Aの探索',
            'Aのタグなし',
          ]);
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '検索欄で「-」を付けた言葉・作者・タグ・システム・分類に当てはまるシナリオを除く',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-exclusions',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          { name: '残るもの' },
          { name: '廃墟の話' },
          { name: '作者あり', author: '山田太郎' },
          { name: 'タグあり', tags: ['探索'] },
          { name: 'システムB', system: 'b' },
          { name: 'お気に入り', likedBy: ['confirmed-player'] },
          { name: 'プレイ済み', playedBy: ['confirmed-player'] },
          {
            name: '他人の記録',
            likedBy: ['outsider'],
            playedBy: ['outsider'],
          },
        ],
        async (fixture, evidence) => {
          const all = [...fixture.search.nameById.values()];
          for (const [text, excluded] of [
            ['-廃墟', '廃墟の話'],
            ['-author:山田', '作者あり'],
            [`-tags:${fixture.search.tag('探索').name}`, 'タグあり'],
            [`-system:${SEARCH_SYSTEMS.b.name}`, 'システムB'],
            ['-is:fav', 'お気に入り'],
            ['-is:played', 'プレイ済み'],
          ] as const)
            expectFound(
              await searchByText(fixture, 'confirmed-player', text),
              all.filter((name) => name !== excluded),
            );
          expectFound(
            await searchByText(fixture, 'confirmed-player', '-is:unplayed'),
            ['プレイ済み'],
          );
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '人数と時間は範囲が重なるものに絞り、登録されていない端は制限なしとして扱う',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-ranges',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          {
            name: '両端あり',
            min_player: 3,
            max_player: 5,
            min_playtime: 180,
            max_playtime: 300,
          },
          { name: '下限だけ', min_player: 4, min_playtime: 240 },
          { name: '上限だけ', max_player: 4, max_playtime: 240 },
          { name: '登録なし' },
          {
            name: '大人数で長時間',
            min_player: 25,
            max_player: 30,
            min_playtime: 15_000,
            max_playtime: 18_000,
          },
          {
            name: '9人で30分',
            min_player: 9,
            max_player: 9,
            min_playtime: 20,
            max_playtime: 30,
          },
        ],
        async (fixture, evidence) => {
          // 人数（人）と時間（時間）に同じ数の範囲を登録しているので、結果も同じになる。
          for (const [min, max, expected] of [
            [1, 2, ['上限だけ', '登録なし']],
            [1, 3, ['両端あり', '上限だけ', '登録なし']],
            [4, 6, ['両端あり', '下限だけ', '上限だけ', '登録なし']],
            [5, 6, ['両端あり', '下限だけ', '登録なし']],
            [6, 8, ['下限だけ', '登録なし']],
          ] as const) {
            expectFound(
              await searchBy(fixture, 'anonymous', {
                minPlayer: min,
                maxPlayer: max,
              }),
              expected,
            );
            expectFound(
              await searchBy(fixture, 'anonymous', {
                minPlaytime: min,
                maxPlaytime: max,
              }),
              expected,
            );
          }
          // 片側だけの指定は、指定しなかった側を制限なしとして扱う。
          for (const [text, expected] of [
            [
              'players:3-',
              [
                '両端あり',
                '下限だけ',
                '上限だけ',
                '登録なし',
                '大人数で長時間',
                '9人で30分',
              ],
            ],
            ['players:-4', ['両端あり', '下限だけ', '上限だけ', '登録なし']],
            [
              'time:3-',
              [
                '両端あり',
                '下限だけ',
                '上限だけ',
                '登録なし',
                '大人数で長時間',
              ],
            ],
            [
              'time:-4',
              ['両端あり', '下限だけ', '上限だけ', '登録なし', '9人で30分'],
            ],
          ] as const)
            expectFound(
              await searchByText(fixture, 'anonymous', text),
              expected,
            );
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '指定した順に並べ、値が同じなら新しいもの、時間の登録が無いものは最後にする',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-order',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          { name: '2〜4時間', min_playtime: 120, max_playtime: 240 },
          { name: '最長1時間', max_playtime: 60 },
          { name: '登録なし（古い）' },
          { name: '最短5時間', min_playtime: 300 },
          { name: '2〜3時間', min_playtime: 120, max_playtime: 180 },
          { name: '3〜4時間', min_playtime: 180, max_playtime: 240 },
          { name: '登録なし（新しい）' },
        ],
        async (fixture, evidence) => {
          const registered = [...fixture.search.nameById.values()];
          const order = async (sort: SortOption) =>
            (await searchBy(fixture, 'anonymous', {}, sort)).names;

          const unspecified = await request(
            fixture,
            'anonymous',
            '/api/scenarios/search',
          );
          expect(unspecified.names).toEqual([...registered].reverse());
          expect(await order('oldest')).toEqual(registered);
          expect(await order('playtime_asc')).toEqual([
            '最長1時間',
            '2〜3時間',
            '2〜4時間',
            '3〜4時間',
            '最短5時間',
            '登録なし（新しい）',
            '登録なし（古い）',
          ]);
          expect(await order('playtime_desc')).toEqual([
            '最短5時間',
            '3〜4時間',
            '2〜4時間',
            '2〜3時間',
            '最長1時間',
            '登録なし（新しい）',
            '登録なし（古い）',
          ]);
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    'お気に入り・プレイ済み・未プレイを選ぶと、自分の記録に合うシナリオだけになる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-categories',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          { name: '記録なし' },
          { name: 'お気に入り', likedBy: ['confirmed-player'] },
          { name: 'プレイ済み', playedBy: ['confirmed-player'] },
          {
            name: '両方',
            likedBy: ['confirmed-player'],
            playedBy: ['confirmed-player'],
          },
          {
            name: '他人の記録',
            likedBy: ['outsider'],
            playedBy: ['outsider'],
          },
        ],
        async (fixture, evidence) => {
          const find = (is: FilterParams['is']) =>
            searchBy(fixture, 'confirmed-player', { is });
          expectFound(await find('fav'), ['お気に入り', '両方']);
          expectFound(await find('played'), ['プレイ済み', '両方']);
          expectFound(await find('unplayed'), [
            '記録なし',
            'お気に入り',
            '他人の記録',
          ]);
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '分類の件数は自分の記録から数え、ほかの条件を変えても変わらない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-category-counts',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          { name: '記録なし1' },
          { name: '記録なし2', likedBy: ['outsider'], playedBy: ['outsider'] },
          { name: 'お気に入り1', likedBy: ['confirmed-player'] },
          { name: 'お気に入り2', likedBy: ['confirmed-player'] },
          { name: 'お気に入り3', likedBy: ['confirmed-player'] },
          { name: 'プレイ済み', playedBy: ['confirmed-player'] },
        ],
        async (fixture, evidence) => {
          const counts = { all: 6, fav: 3, played: 1, unplayed: 5 };
          const none = await searchBy(fixture, 'confirmed-player', {});
          expect(none.categoryCounts).toEqual(counts);
          for (const filter of [
            { q: 'お気に入り1' },
            { is: 'played' },
            { systems: [SEARCH_SYSTEMS.b.systemId] },
          ] satisfies Partial<FilterParams>[]) {
            const result = await searchBy(fixture, 'confirmed-player', filter);
            expect(result.totalCount).toBeLessThan(none.totalCount);
            expect(result.categoryCounts).toEqual(counts);
          }
          completeIntegrationCheck(evidence, SEARCH, 'response');
        },
      );
    },
  );

  test(
    '未ログインで分類を含める・除く条件にすると、APIでもRPCでも1件も返さない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-category-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          { name: '記録なし' },
          { name: '他人の記録', likedBy: ['outsider'], playedBy: ['outsider'] },
        ],
        async (fixture, evidence) => {
          const all = await searchBy(fixture, 'anonymous', {});
          expectFound(all, ['記録なし', '他人の記録']);
          const { client } = fixture.actors.anonymous;
          for (const category of scenarioCategories) {
            for (const filter of [{ is: category }, { notIs: [category] }]) {
              const result = await searchBy(fixture, 'anonymous', filter);
              expect(result.names).toEqual([]);
            }
            for (const args of [
              { p_category: category },
              { p_not_categories: [category] },
            ]) {
              const { data, error } = await client.rpc(
                'search_scenarios',
                args,
              );
              expect(error).toBeNull();
              expect(data).toEqual([]);
            }
          }
          completeIntegrationCheck(evidence, SEARCH, 'authorization');
        },
      );
    },
  );

  test(
    'ほかの利用者だけがお気に入りにしたシナリオは、APIでもRPCでも自分のお気に入りに出ない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-search-category-own',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          { name: '自分のお気に入り', likedBy: ['confirmed-player'] },
          { name: '他人のお気に入り', likedBy: ['outsider'] },
        ],
        async (fixture, evidence) => {
          expectFound(
            await searchBy(fixture, 'confirmed-player', { is: 'fav' }),
            ['自分のお気に入り'],
          );
          const { data, error } = await fixture.actors[
            'confirmed-player'
          ].client.rpc('search_scenarios', { p_category: 'fav' });
          expect(error).toBeNull();
          expect(data?.map(({ name }) => name)).toEqual(['自分のお気に入り']);
          completeIntegrationCheck(evidence, SEARCH, 'authorization');
        },
      );
    },
  );

  for (const variant of ['anonymous', 'creator-only', 'outsider'] as const)
    test(
      `条件なしの検索は、登録されたすべてのシナリオを対象にする（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'scenario-search-public',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          [
            { name: '登録の少ないシナリオ' },
            {
              name: '登録の多いシナリオ',
              system: 'b',
              author: '山田太郎',
              tags: ['探索'],
              likedBy: ['outsider'],
            },
          ],
          async (fixture, evidence) => {
            const result = await searchBy(fixture, variant, {});
            expectFound(result, ['登録の少ないシナリオ', '登録の多いシナリオ']);
            expect(result.totalCount).toBe(await countRegisteredScenarios());
            completeIntegrationCheck(evidence, SEARCH, 'response');
          },
        );
      },
    );
});
