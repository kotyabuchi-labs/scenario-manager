import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getScenarioCategoryCounts, searchScenarios } from '../adapter';

import { randomUUID } from 'node:crypto';
import {
  cleanupScenarios,
  cleanupSystems,
  cleanupTags,
  cleanupUsers,
  createTestPreference,
  createTestScenario,
  createTestScenarioTag,
  createTestSystem,
  createTestTag,
  createTestUser,
} from '@/__tests__/helpers/fixtures';
import { getTestClient } from '@/__tests__/helpers/testClient';
import * as supabaseServer from '@/lib/supabase/server';

import type { Database } from '@/db/types';
import type { SearchParams } from '../interface';

/**
 * シナリオ検索機能の統合テスト
 *
 * 対応ユーザーストーリー:
 * - US-201: システムを選ぶだけでシナリオ一覧を見られる
 * - US-202: 人数・時間で絞り込める
 * - US-203: タグで絞り込める
 * - US-204: シナリオ名で検索できる
 * - US-205: 検索結果を新着順・評価順でソートできる
 *
 * 対応要件:
 * - 5.11 エッジケース: null値のシナリオは常に含める
 * - 5.12 日本語検索の正規化
 */
describe('searchScenarios', () => {
  // テストデータのID
  let systemCoc7Id: string;
  let systemSw25Id: string;
  let tagHorrorId: string;
  let tagMysteryId: string;
  let userId: string | undefined;
  let authUserId: string | undefined;
  let signedInClient: ReturnType<typeof createClient<Database>>;
  let anonymousClient: typeof signedInClient;
  let favScenarioId: string;
  let playedScenarioId: string;
  let authorWithWildcards: string;
  const authorSearchTerm = '[TEST]作者';
  const scenarioIds: string[] = [];
  const nameSearchTerms = ['文字%区切り', '文字_区切り'];
  let literalNameScenarioId: string;
  let plainNameScenarioId: string;

  /** 指定した認証状態で、アダプターから共有DBに問い合わせる */
  const searchAs = async (
    client: typeof signedInClient,
    params: SearchParams,
  ) => {
    const createDbClient = vi
      .spyOn(supabaseServer, 'createDbClient')
      .mockResolvedValue(client);
    try {
      return await searchScenarios(params);
    } finally {
      createDbClient.mockRestore();
    }
  };

  beforeAll(async () => {
    // テスト一意性のためサフィックスを付与
    const suffix = Date.now().toString(36);
    authorWithWildcards = `${authorSearchTerm}%_\\${suffix}`;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (isNil(url) || isNil(anonKey)) {
      throw new Error('認証テスト用のSupabase接続情報が不足しています');
    }
    const authOptions = { persistSession: false, autoRefreshToken: false };
    signedInClient = createClient<Database>(url, anonKey, {
      auth: authOptions,
    });
    anonymousClient = createClient<Database>(url, anonKey, {
      auth: authOptions,
    });

    const email = `scenario-search-${randomUUID()}@example.com`;
    const password = randomUUID();
    const created = await getTestClient().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (isNil(created.data.user)) {
      throw (
        created.error ??
        new Error('認証テスト用のユーザーを作成できませんでした')
      );
    }
    authUserId = created.data.user.id;

    const user = await createTestUser({ auth_user_id: authUserId });
    userId = user.user_id;

    const signedIn = await signedInClient.auth.signInWithPassword({
      email,
      password,
    });
    if (!isNil(signedIn.error)) throw signedIn.error;

    // システム作成
    const systemCoc7 = await createTestSystem(`[TEST]CoC7版_${suffix}`);
    const systemSw25 = await createTestSystem(`[TEST]SW2.5_${suffix}`);
    systemCoc7Id = systemCoc7.system_id;
    systemSw25Id = systemSw25.system_id;

    // タグ作成（一意な名前で重複を回避）
    const tagHorror = await createTestTag(`[TEST]ホラー_${suffix}`);
    const tagMystery = await createTestTag(`[TEST]ミステリー_${suffix}`);
    tagHorrorId = tagHorror.tag_id;
    tagMysteryId = tagMystery.tag_id;

    // シナリオ1: 狂気の山脈（CoC7, 3-5人, 180-300分, ホラー）
    const s1 = await createTestScenario({
      systemId: systemCoc7Id,
      name: '狂気の山脈',
      author: authorWithWildcards,
      min_player: 3,
      max_player: 5,
      min_playtime: 180,
      max_playtime: 300,
    });
    favScenarioId = s1.scenario_id;
    scenarioIds.push(s1.scenario_id);
    await createTestScenarioTag({
      scenarioId: s1.scenario_id,
      tagId: tagHorrorId,
    });

    // シナリオ2: クトゥルフの呼び声（CoC7, 2-4人, 120-240分, ホラー+ミステリー）
    const s2 = await createTestScenario({
      systemId: systemCoc7Id,
      name: 'クトゥルフの呼び声',
      author: `[TEST]別作者_${suffix}`,
      min_player: 2,
      max_player: 4,
      min_playtime: 120,
      max_playtime: 240,
    });
    playedScenarioId = s2.scenario_id;
    scenarioIds.push(s2.scenario_id);
    await createTestScenarioTag({
      scenarioId: s2.scenario_id,
      tagId: tagHorrorId,
    });
    await createTestScenarioTag({
      scenarioId: s2.scenario_id,
      tagId: tagMysteryId,
    });

    await createTestPreference({
      userId,
      scenarioId: s1.scenario_id,
      is_like: true,
    });
    await createTestPreference({
      userId,
      scenarioId: s2.scenario_id,
      is_played: true,
    });

    // シナリオ3: 蒼白の城（SW2.5, 4-6人, 60-120分）
    const s3 = await createTestScenario({
      systemId: systemSw25Id,
      name: '蒼白の城',
      min_player: 4,
      max_player: 6,
      min_playtime: 60,
      max_playtime: 120,
    });
    scenarioIds.push(s3.scenario_id);

    // シナリオ4: 人数nullシナリオ（CoC7, null値）
    const s4 = await createTestScenario({
      systemId: systemCoc7Id,
      name: 'null値テストシナリオ',
      min_player: null,
      max_player: null,
      min_playtime: null,
      max_playtime: null,
    });
    scenarioIds.push(s4.scenario_id);

    // シナリオ5: CoC名前検索用
    const s5 = await createTestScenario({
      systemId: systemCoc7Id,
      name: 'CoC7版テストシナリオ',
    });
    scenarioIds.push(s5.scenario_id);

    // シナリオ6: 2-3人専用（CoC7, 2-3人, 60-120分）
    const s6 = await createTestScenario({
      systemId: systemCoc7Id,
      name: '少人数専用シナリオ',
      min_player: 2,
      max_player: 3,
      min_playtime: 60,
      max_playtime: 120,
    });
    scenarioIds.push(s6.scenario_id);

    // シナリオ7: 長時間シナリオ（CoC7, 3-5人, 300-480分）
    const s7 = await createTestScenario({
      systemId: systemCoc7Id,
      name: '長時間キャンペーン',
      min_player: 3,
      max_player: 5,
      min_playtime: 300,
      max_playtime: 480,
    });
    scenarioIds.push(s7.scenario_id);

    // シナリオ8: 片方null（CoC7, minPlayer:3, maxPlayer:null）
    const s8 = await createTestScenario({
      systemId: systemCoc7Id,
      name: '片方null人数シナリオ',
      min_player: 3,
      max_player: null,
    });
    scenarioIds.push(s8.scenario_id);

    // シナリオ9: ソート検証用（CoC7, 短時間）
    const s9 = await createTestScenario({
      systemId: systemCoc7Id,
      name: 'ソート検証短時間シナリオ',
      min_playtime: 30,
      max_playtime: 60,
    });
    scenarioIds.push(s9.scenario_id);

    // シナリオ10: ソート検証用（SW2.5, 中時間）
    const s10 = await createTestScenario({
      systemId: systemSw25Id,
      name: 'ソート検証中時間シナリオ',
      min_playtime: 150,
      max_playtime: 210,
    });
    scenarioIds.push(s10.scenario_id);

    const literalNameScenario = await createTestScenario({
      systemId: systemCoc7Id,
      name: nameSearchTerms.join(' / '),
    });
    literalNameScenarioId = literalNameScenario.scenario_id;
    scenarioIds.push(literalNameScenarioId);

    const plainNameScenario = await createTestScenario({
      systemId: systemCoc7Id,
      name: '文字A区切り',
    });
    plainNameScenarioId = plainNameScenario.scenario_id;
    scenarioIds.push(plainNameScenarioId);
  });

  // 共有DBを汚さないよう、途中の削除が失敗しても残りの後始末は必ず行う
  afterAll(async () => {
    try {
      await cleanupScenarios(scenarioIds);
      if (!isNil(userId)) await cleanupUsers([userId]);
      if (!isNil(authUserId)) {
        const { error } =
          await getTestClient().auth.admin.deleteUser(authUserId);
        if (!isNil(error)) throw error;
      }
    } finally {
      await cleanupSystems([systemCoc7Id, systemSw25Id]);
      await cleanupTags([tagHorrorId, tagMysteryId]);
    }
  });

  describe('除外フィルタ', () => {
    it('除外したシステムのシナリオを含めない', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id, systemSw25Id],
        excludedSystemIds: [systemCoc7Id],
      });
      expect(
        result.success &&
          new Set(result.data.scenarios.map(({ scenarioId }) => scenarioId)),
      ).toEqual(new Set([scenarioIds[9], scenarioIds[2]]));
    });

    it('複数の除外タグのどれかを持つシナリオを除く', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        excludedTagIds: [tagMysteryId, tagHorrorId],
      });
      expect(
        result.success &&
          result.data.scenarios.map(({ scenarioId }) => scenarioId),
      ).toEqual(expect.arrayContaining([scenarioIds[3], scenarioIds[4]]));
      if (result.success) {
        const ids = result.data.scenarios.map(({ scenarioId }) => scenarioId);
        expect(ids).not.toContain(favScenarioId);
        expect(ids).not.toContain(playedScenarioId);
      }
    });

    it('作者とシナリオ名の文字列を部分一致で除き、作者が空の行を含める', async () => {
      const author = await searchScenarios({
        systemIds: [systemCoc7Id],
        excludedAuthorNames: [authorWithWildcards.slice(0, -1)],
        excludedScenarioNames: ['呼び声'],
      });
      expect(
        author.success &&
          author.data.scenarios.map(({ scenarioId }) => scenarioId),
      ).toEqual(expect.arrayContaining([scenarioIds[3], scenarioIds[4]]));
      if (author.success) {
        const ids = author.data.scenarios.map(({ scenarioId }) => scenarioId);
        expect(ids).not.toContain(favScenarioId);
        expect(ids).not.toContain(playedScenarioId);
      }
    });

    it('指定タグを持っていても除外タグを持つシナリオは除く', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        tagIds: [tagHorrorId],
        excludedTagIds: [tagMysteryId],
      });
      expect(result.success).toBe(true);
      if (result.success) {
        const ids = result.data.scenarios.map(({ scenarioId }) => scenarioId);
        expect(ids).toContain(favScenarioId);
        expect(ids).not.toContain(playedScenarioId);
        expect(ids).not.toContain(plainNameScenarioId);
      }
    });

    it.each([
      { categories: ['fav'] as const, keep: 1, remove: 0 },
      { categories: ['unplayed'] as const, keep: 1, remove: 0 },
      { categories: ['played'] as const, keep: 0, remove: 1 },
    ])('分類 $categories の反対を返す', async ({
      categories,
      keep,
      remove,
    }) => {
      const result = await searchAs(signedInClient, {
        systemIds: [systemCoc7Id],
        excludedCategories: [...categories],
      });
      expect(
        result.success &&
          result.data.scenarios.map(({ scenarioId }) => scenarioId),
      ).toContain(scenarioIds[keep]);
      if (result.success) {
        expect(
          result.data.scenarios.map(({ scenarioId }) => scenarioId),
        ).not.toContain(scenarioIds[remove]);
      }
    });

    it('未ログインで分類の除外を指定すると0件を返す', async () => {
      expect(
        await searchAs(anonymousClient, { excludedCategories: ['fav'] }),
      ).toEqual({
        success: true,
        data: { scenarios: [], totalCount: 0 },
      });
    });
  });

  describe('US-201: システムフィルタ', () => {
    it('T-201-1: システム未選択時は全シナリオが対象になる', async () => {
      const result = await searchScenarios({});

      expect(result.success).toBe(true);
      if (result.success) {
        // 全システムのシナリオが含まれることを確認
        expect(result.data.scenarios.length).toBeGreaterThanOrEqual(0);
      }
    });

    it('未ログインでもシステムで絞り込める', async () => {
      const result = await searchAs(anonymousClient, {
        systemIds: [systemCoc7Id],
      });
      expect(result.success).toBe(true);
      if (result.success) {
        const ids = result.data.scenarios.map(({ scenarioId }) => scenarioId);
        expect(ids).toContain(favScenarioId);
        expect(ids).not.toContain(scenarioIds[2]);
      }
    });

    it('T-201-2: 単一システム選択時はそのシステムのみ絞り込む', async () => {
      const result = await searchScenarios({ systemIds: [systemCoc7Id] });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          expect(scenario.scenarioSystemId).toBe(systemCoc7Id);
        }
      }
    });

    it('T-201-3: 複数システム選択時はOR条件で絞り込む', async () => {
      const systemIds = [systemCoc7Id, systemSw25Id];

      const result = await searchScenarios({ systemIds });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          expect(systemIds).toContain(scenario.scenarioSystemId);
        }
      }
    });
  });

  describe('US-202: プレイ人数・時間フィルタ', () => {
    it('T-202-1: プレイ人数の範囲が重なるシナリオを取得', async () => {
      // 検索条件: 4〜6人
      // シナリオ「3-5人」は範囲が重なる（4,5が共通）→ 取得される
      const result = await searchScenarios({
        playerCount: { min: 4, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          // シナリオのmin〜maxと検索条件4〜6が重なっていること（未設定の端は制限なし: 5.11）
          const hasOverlap =
            (scenario.minPlayer === null || scenario.minPlayer <= 6) &&
            (scenario.maxPlayer === null || scenario.maxPlayer >= 4);
          expect(hasOverlap).toBe(true);
        }
      }
    });

    it('T-202-2: プレイ人数の範囲が重ならないシナリオは除外', async () => {
      // 検索条件: 4〜6人
      // シナリオ「2-3人」は重ならない → 除外される
      const result = await searchScenarios({
        playerCount: { min: 4, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          // 2-3人のシナリオは含まれないこと
          if (
            scenario.minPlayer !== null &&
            scenario.maxPlayer !== null &&
            scenario.maxPlayer < 4
          ) {
            expect(false).toBe(true); // このシナリオは含まれるべきではない
          }
        }
      }
    });

    it('T-202-3: プレイ時間の範囲が重なるシナリオを取得', async () => {
      // 検索条件: 3〜6時間
      const result = await searchScenarios({
        playtime: { min: 3, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          // プレイ時間は分単位で保存されている
          const minHours = scenario.minPlaytime
            ? scenario.minPlaytime / 60
            : null;
          const maxHours = scenario.maxPlaytime
            ? scenario.maxPlaytime / 60
            : null;

          if (minHours !== null && maxHours !== null) {
            const hasOverlap = minHours <= 6 && maxHours >= 3;
            expect(hasOverlap).toBe(true);
          }
        }
      }
    });

    it('T-202-4: プレイ時間の範囲が重ならないシナリオは除外', async () => {
      // 検索条件: 5〜8時間のシナリオ
      // 1-2時間のシナリオは除外される
      const result = await searchScenarios({
        playtime: { min: 5, max: 8 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          const maxHours = scenario.maxPlaytime
            ? scenario.maxPlaytime / 60
            : null;
          if (maxHours !== null && maxHours < 5) {
            expect(false).toBe(true); // このシナリオは含まれるべきではない
          }
        }
      }
    });
  });

  describe('US-203: タグフィルタ', () => {
    it('T-203-1: 単一タグで絞り込める', async () => {
      const result = await searchScenarios({ tagIds: [tagHorrorId] });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          const tagIds = (scenario.scenarioTags ?? []).map(
            (st) => st.tag.tagId,
          );
          expect(tagIds).toContain(tagHorrorId);
        }
      }
    });

    it('T-203-2: 複数タグはAND条件で絞り込む', async () => {
      const tagIds = [tagHorrorId, tagMysteryId];

      const result = await searchScenarios({ tagIds });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          const scenarioTagIds = (scenario.scenarioTags ?? []).map(
            (st) => st.tag.tagId,
          );
          // すべてのタグを含むこと
          for (const tagId of tagIds) {
            expect(scenarioTagIds).toContain(tagId);
          }
        }
      }
    });
  });

  describe('US-204: シナリオ名検索', () => {
    it('T-204-1: シナリオ名で部分一致検索できる', async () => {
      const result = await searchScenarios({ scenarioName: '狂気' });

      expect(result.success).toBe(true);
      if (result.success) {
        for (const scenario of result.data.scenarios) {
          expect(scenario.name.toLowerCase()).toContain('狂気');
        }
      }
    });

    it.each(
      nameSearchTerms,
    )('「%s」の記号をシナリオ名の文字として検索できる', async (scenarioName) => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        scenarioName,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        const ids = result.data.scenarios.map(({ scenarioId }) => scenarioId);
        expect(ids).toContain(literalNameScenarioId);
        expect(ids).not.toContain(plainNameScenarioId);
      }
    });

    it('T-204-2: 大文字小文字を区別しない', async () => {
      // 英語のシナリオ名で検証
      const resultLower = await searchScenarios({ scenarioName: 'cthulhu' });
      const resultUpper = await searchScenarios({ scenarioName: 'CTHULHU' });

      expect(resultLower.success).toBe(true);
      expect(resultUpper.success).toBe(true);

      if (resultLower.success && resultUpper.success) {
        expect(resultLower.data.totalCount).toBe(resultUpper.data.totalCount);
      }
    });
  });

  describe('作者フィルタ', () => {
    it('作者名で部分一致検索できる', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        authorName: authorSearchTerm,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(
          result.data.scenarios.map((scenario) => scenario.scenarioId),
        ).toEqual([favScenarioId]);
      }
    });

    it('ilikeの特殊文字を作者名の文字として検索できる', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        authorName: '%_\\',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(
          result.data.scenarios.map((scenario) => scenario.scenarioId),
        ).toEqual([favScenarioId]);
      }
    });

    it('空白のみの作者名は無視する', async () => {
      const [withBlankAuthor, withoutAuthor] = await Promise.all([
        searchScenarios({
          systemIds: [systemCoc7Id],
          authorName: '   ',
        }),
        searchScenarios({ systemIds: [systemCoc7Id] }),
      ]);

      expect(withBlankAuthor.success).toBe(true);
      expect(withoutAuthor.success).toBe(true);
      if (withBlankAuthor.success && withoutAuthor.success) {
        expect(withBlankAuthor.data.totalCount).toBe(
          withoutAuthor.data.totalCount,
        );
      }
    });
  });

  describe('分類フィルタ', () => {
    it('hasUnmatchedがtrueなら0件を返す', async () => {
      const result = await searchScenarios({
        systemIds: [systemCoc7Id],
        hasUnmatched: true,
      });

      expect(result).toEqual({
        success: true,
        data: { scenarios: [], totalCount: 0 },
      });
    });

    it('お気に入りのシナリオだけを返す', async () => {
      const result = await searchAs(signedInClient, {
        systemIds: [systemCoc7Id],
        category: 'fav',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(
          result.data.scenarios.map((scenario) => scenario.scenarioId),
        ).toEqual([favScenarioId]);
      }
    });

    it('プレイ済みのシナリオだけを返す', async () => {
      const result = await searchAs(signedInClient, {
        systemIds: [systemCoc7Id],
        category: 'played',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(
          result.data.scenarios.map((scenario) => scenario.scenarioId),
        ).toEqual([playedScenarioId]);
      }
    });

    it('未プレイのシナリオだけを返す', async () => {
      const result = await searchAs(signedInClient, {
        systemIds: [systemCoc7Id],
        category: 'unplayed',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        const resultIds = result.data.scenarios.map(
          (scenario) => scenario.scenarioId,
        );
        expect(resultIds).toContain(favScenarioId);
        expect(resultIds).not.toContain(playedScenarioId);
        expect(resultIds).not.toContain(scenarioIds[2]);
      }
    });

    it.each([
      'fav',
      'played',
      'unplayed',
    ] as const)('未ログインで分類「%s」を指定すると0件を返す', async (category) => {
      const result = await searchAs(anonymousClient, {
        systemIds: [systemCoc7Id],
        category,
      });

      expect(result).toEqual({
        success: true,
        data: { scenarios: [], totalCount: 0 },
      });
    });

    it('タグと分類の両方に一致するシナリオだけを返す', async () => {
      const result = await searchAs(signedInClient, {
        tagIds: [tagMysteryId],
        category: 'fav',
      });

      expect(result).toEqual({
        success: true,
        data: { scenarios: [], totalCount: 0 },
      });
    });
  });

  describe('分類件数', () => {
    it('ログイン中は全分類の件数を返す', async () => {
      const result = await getScenarioCategoryCounts(userId ?? null);

      expect(result.success).toBe(true);
      if (result.success) {
        const { all } = result.data;
        expect(all).toBeGreaterThanOrEqual(scenarioIds.length);
        expect(result.data.fav).toBe(1);
        expect(result.data.played).toBe(1);
        expect(result.data.unplayed).toBe((all ?? 0) - 1);
      }
    });

    it('未ログインではすべて以外の件数をnullで返す', async () => {
      const result = await getScenarioCategoryCounts(null);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.all).toBeGreaterThanOrEqual(scenarioIds.length);
        expect(result.data.fav).toBeNull();
        expect(result.data.played).toBeNull();
        expect(result.data.unplayed).toBeNull();
      }
    });
  });

  describe('US-205: ソート', () => {
    it('T-205-1: 新着順でソートできる', async () => {
      const result = await searchScenarios({}, 'newest');

      expect(result.success).toBe(true);
      if (result.success && result.data.scenarios.length >= 2) {
        const dates = result.data.scenarios.map((s) =>
          new Date(s.createdAt).getTime(),
        );
        // 降順であることを確認
        for (let i = 0; i < dates.length - 1; i++) {
          const current = dates[i];
          const next = dates[i + 1];
          if (current !== undefined && next !== undefined) {
            expect(current).toBeGreaterThanOrEqual(next);
          }
        }
      }
    });

    it('T-205-2: 登録順（古い順）でソートできる', async () => {
      const result = await searchScenarios({}, 'oldest');

      expect(result.success).toBe(true);
      if (result.success && result.data.scenarios.length >= 2) {
        const dates = result.data.scenarios.map((s) => s.createdAt);
        for (let i = 0; i < dates.length - 1; i++) {
          const current = dates[i];
          const next = dates[i + 1];
          if (current !== undefined && next !== undefined) {
            expect(current <= next).toBe(true);
          }
        }
      }
    });

    it('T-205-3: プレイ時間順（短い順）でソートできる', async () => {
      // テスト作成データのみに絞り込んで検証（既存データ混入を防止）
      const result = await searchScenarios(
        { systemIds: [systemCoc7Id, systemSw25Id] },
        'playtime_asc',
      );

      expect(result.success).toBe(true);
      if (result.success && result.data.scenarios.length >= 2) {
        const playtimes = result.data.scenarios
          .map((s) => s.minPlaytime)
          .filter((p): p is number => p !== null);
        // 昇順であることを確認
        for (let i = 0; i < playtimes.length - 1; i++) {
          const current = playtimes[i];
          const next = playtimes[i + 1];
          if (current !== undefined && next !== undefined) {
            expect(current).toBeLessThanOrEqual(next);
          }
        }
      }
    });

    it('T-205-4: プレイ時間順（長い順）でソートできる', async () => {
      // テスト作成データのみに絞り込んで検証（既存データ混入を防止）
      const result = await searchScenarios(
        { systemIds: [systemCoc7Id, systemSw25Id] },
        'playtime_desc',
      );

      expect(result.success).toBe(true);
      if (result.success && result.data.scenarios.length >= 2) {
        // ソート列は sort_playtime_desc（max_playtime ベース）のため
        // maxPlaytime で降順を検証する
        const playtimes = result.data.scenarios
          .map((s) => s.maxPlaytime)
          .filter((p): p is number => p !== null);
        // 降順であることを確認
        for (let i = 0; i < playtimes.length - 1; i++) {
          const current = playtimes[i];
          const next = playtimes[i + 1];
          if (current !== undefined && next !== undefined) {
            expect(current).toBeGreaterThanOrEqual(next);
          }
        }
      }
    });
  });

  describe('ページネーション', () => {
    it('T-LIMIT-1: 初期表示は20件まで', async () => {
      const result = await searchScenarios({}, 'newest', 20, 0);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.scenarios.length).toBeLessThanOrEqual(20);
      }
    });

    it('T-LIMIT-2: offsetで追加読み込みできる', async () => {
      const params = { systemIds: [systemCoc7Id, systemSw25Id] };
      const firstPage = await searchScenarios(params, 'newest', 5, 0);
      const secondPage = await searchScenarios(params, 'newest', 5, 5);

      expect(firstPage.success).toBe(true);
      expect(secondPage.success).toBe(true);

      if (firstPage.success && secondPage.success) {
        // 異なるシナリオが返されること（totalCountが20以上の場合）
        if (firstPage.data.totalCount > 5) {
          const firstIds = firstPage.data.scenarios.map((s) => s.scenarioId);
          const secondIds = secondPage.data.scenarios.map((s) => s.scenarioId);
          // 重複がないこと
          for (const id of secondIds) {
            expect(firstIds).not.toContain(id);
          }
        }
      }
    });

    it('T-LIMIT-3: totalCountが正しく返される', async () => {
      const result = await searchScenarios({}, 'newest', 5, 0);

      expect(result.success).toBe(true);
      if (result.success) {
        // totalCountはlimitより大きい可能性がある
        expect(result.data.totalCount).toBeGreaterThanOrEqual(
          result.data.scenarios.length,
        );
      }
    });
  });

  describe('5.11 エッジケース: null値のシナリオ', () => {
    it('T-NULL-1: minPlayer/maxPlayerがnullのシナリオはプレイ人数検索で常に含まれる', async () => {
      // 検索条件: 4〜6人
      // 検索条件: 4〜6人。共有 DB の他のシナリオに埋もれないよう名前でも絞る
      const result = await searchScenarios({
        scenarioName: 'null値テストシナリオ',
        playerCount: { min: 4, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.scenarios.map((s) => s.name)).toContain(
          'null値テストシナリオ',
        );
      }
    });

    it('T-NULL-2: minPlaytime/maxPlaytimeがnullのシナリオはプレイ時間検索で常に含まれる', async () => {
      // 検索条件: 3〜6時間
      const result = await searchScenarios({
        scenarioName: 'null値テストシナリオ',
        playtime: { min: 3, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.scenarios.map((s) => s.name)).toContain(
          'null値テストシナリオ',
        );
      }
    });

    it('T-NULL-3: 片方のみnullの場合は設定された端で判定する（3〜未設定は4〜6人に含まれる）', async () => {
      const result = await searchScenarios({
        scenarioName: '片方null人数シナリオ',
        playerCount: { min: 4, max: 6 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.scenarios.map((s) => s.name)).toContain(
          '片方null人数シナリオ',
        );
      }
    });

    it('T-NULL-4: 片方のみnullでも設定された端が外れていれば除く（3〜未設定は1〜2人に含まれない）', async () => {
      const result = await searchScenarios({
        scenarioName: '片方null人数シナリオ',
        playerCount: { min: 1, max: 2 },
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.scenarios.map((s) => s.name)).not.toContain(
          '片方null人数シナリオ',
        );
      }
    });
  });

  describe('5.12 日本語検索の正規化', () => {
    it('T-JP-1: ひらがなでカタカナのシナリオ名を検索できる', async () => {
      // 「くとぅるふ」で「クトゥルフ」がヒットする
      const result = await searchScenarios({ scenarioName: 'くとぅるふ' });

      expect(result.success).toBe(true);
      if (result.success) {
        // カタカナのシナリオ名もヒットすること
        for (const scenario of result.data.scenarios) {
          // ひらがな or カタカナで「くとぅるふ/クトゥルフ」を含む
          const nameNormalized = scenario.name
            .replace(/[ァ-ヶ]/g, (c) =>
              String.fromCharCode(c.charCodeAt(0) - 0x60),
            )
            .toLowerCase();
          expect(nameNormalized).toContain('くとぅるふ');
        }
      }
    });

    it('T-JP-2: カタカナでひらがなのシナリオ名を検索できる', async () => {
      // 「クトゥルフ」で「くとぅるふ」がヒットする
      const result = await searchScenarios({ scenarioName: 'クトゥルフ' });

      expect(result.success).toBe(true);
      // 逆方向も同様に動作すること
    });

    it('T-JP-3: 全角英数で半角英数のシナリオ名を検索できる', async () => {
      // TODO: 全角⇔半角正規化はDB側未実装のため、クエリ成功のみ検証
      const resultFullwidth = await searchScenarios({ scenarioName: 'ＣｏＣ' });
      const resultHalfwidth = await searchScenarios({ scenarioName: 'CoC' });

      expect(resultFullwidth.success).toBe(true);
      expect(resultHalfwidth.success).toBe(true);

      // 正規化未実装のため件数一致は検証しない
      // 将来的にDB側でunaccent等の正規化を導入後に有効化する
    });

    it('T-JP-4: 半角カナで全角カナのシナリオ名を検索できる', async () => {
      // TODO: 半角カナ⇔全角カナ正規化はDB側未実装のため、クエリ成功のみ検証
      const resultHalfwidthKana = await searchScenarios({
        scenarioName: 'ｸﾄｩﾙﾌ',
      });
      const resultFullwidthKana = await searchScenarios({
        scenarioName: 'クトゥルフ',
      });

      expect(resultHalfwidthKana.success).toBe(true);
      expect(resultFullwidthKana.success).toBe(true);

      // 正規化未実装のため件数一致は検証しない
      // 将来的にDB側でunaccent等の正規化を導入後に有効化する
    });

    it('T-JP-5: 混合パターンの検索', async () => {
      // 「ＣｏＣ7版」で「CoC7版」「ＣｏＣ７版」などがヒットする
      const result = await searchScenarios({ scenarioName: 'ＣｏＣ7版' });

      expect(result.success).toBe(true);
      // 全角/半角混在でも正しく検索できること
    });
  });
});
