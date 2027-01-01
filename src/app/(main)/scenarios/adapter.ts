import { isNil } from 'ramda';

import { normalizeDistributeUrl } from './normalizeDistributeUrl';
import { MINUTES_PER_HOUR } from './playtimeUnits';
import {
  SCENARIO_CREATE_FAILED_MESSAGE,
  SCENARIO_LIMIT_MESSAGE,
  SCENARIO_UPDATE_FAILED_MESSAGE,
} from './saveFailedMessages';

import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { isLimitExceeded } from '@/lib/supabase/limitExceeded';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type {
  ScenarioCardData,
  ScenarioCategoryCounts,
  ScenarioInput,
  ScenarioSystem,
  ScenarioUpdateInput,
  ScenarioWithRelations,
  SearchParams,
  SortOption,
  Tag,
} from './interface';

type SearchScenariosResult = {
  scenarios: ScenarioWithRelations[];
  totalCount: number;
};

type PreferenceUserId =
  Database['public']['Tables']['user_scenario_preferences']['Row']['user_id'];

const PREFERENCE_COLUMNS = {
  userId: 'user_id',
  isLike: 'is_like',
  scenarioId: 'scenario_id',
  isPlayed: 'is_played',
} as const;

const nonEmptyValues = (values?: string[]) => {
  const entries = values?.map((value) => value.trim()).filter(Boolean);
  return entries?.length ? entries : undefined;
};

/**
 * DBでシナリオを絞り込み、並び順とページ範囲を適用する
 */
export const searchScenarios = async (
  params: SearchParams,
  sort: SortOption = 'newest',
  limit = 20,
  offset = 0,
): Promise<Result<SearchScenariosResult>> => {
  if (params.hasUnmatched === true) {
    return ok({ scenarios: [], totalCount: 0 });
  }

  try {
    const { category } = params;
    const { min: playerMin, max: playerMax } = params.playerCount ?? {};
    const { min: playtimeMin, max: playtimeMax } = params.playtime ?? {};
    const systemIds = nonEmptyValues(params.systemIds);
    const excludedSystemIds = nonEmptyValues(params.excludedSystemIds);
    const tagIds = nonEmptyValues(params.tagIds);
    const excludedTagIds = nonEmptyValues(params.excludedTagIds);
    const name = params.scenarioName?.trim();
    const excludedNames = nonEmptyValues(params.excludedScenarioNames);
    const author = params.authorName?.trim();
    const excludedAuthors = nonEmptyValues(params.excludedAuthorNames);
    const excludedCategories = nonEmptyValues(params.excludedCategories);

    const args: Database['public']['Functions']['search_scenarios']['Args'] = {
      ...(isNil(systemIds) ? {} : { p_system_ids: systemIds }),
      ...(isNil(excludedSystemIds)
        ? {}
        : { p_not_system_ids: excludedSystemIds }),
      ...(isNil(tagIds) ? {} : { p_tag_ids: tagIds }),
      ...(isNil(excludedTagIds) ? {} : { p_not_tag_ids: excludedTagIds }),
      ...(name ? { p_name: name } : {}),
      ...(isNil(excludedNames) ? {} : { p_not_names: excludedNames }),
      ...(author ? { p_author: author } : {}),
      ...(isNil(excludedAuthors) ? {} : { p_not_authors: excludedAuthors }),
      ...(isNil(playerMin) ? {} : { p_player_min: playerMin }),
      ...(isNil(playerMax) ? {} : { p_player_max: playerMax }),
      ...(isNil(playtimeMin)
        ? {}
        : { p_playtime_min_minutes: playtimeMin * MINUTES_PER_HOUR }),
      ...(isNil(playtimeMax)
        ? {}
        : { p_playtime_max_minutes: playtimeMax * MINUTES_PER_HOUR }),
      ...(isNil(category) ? {} : { p_category: category }),
      ...(isNil(excludedCategories)
        ? {}
        : { p_not_categories: excludedCategories }),
    };

    const supabase = await createDbClient();
    const query = supabase
      .rpc('search_scenarios', args, { count: 'exact' })
      .select(
        '*, system:scenario_systems(*), scenarioTags:scenario_tags(tag:tags(*))',
      );

    // プレイ時間は生成カラムを使い、同値の場合はシナリオIDで順序を確定する。
    switch (sort) {
      case 'newest':
        query.order('created_at', { ascending: false });
        break;
      case 'oldest':
        query.order('created_at', { ascending: true });
        break;
      case 'playtime_asc':
        query.order('sort_playtime_asc', {
          ascending: true,
          nullsFirst: false,
        });
        break;
      case 'playtime_desc':
        query.order('sort_playtime_desc', {
          ascending: false,
          nullsFirst: false,
        });
        break;
    }
    const { data, error, count } = await query
      .order('scenario_id', { ascending: false })
      .range(offset, offset + limit - 1);

    if (!isNil(error)) {
      return err(new Error(error.message));
    }

    return ok({
      scenarios: (data ?? []).map(
        (scenario) => camelCaseKeys(scenario) as ScenarioWithRelations,
      ),
      totalCount: count ?? 0,
    });
  } catch (error) {
    return err(error instanceof Error ? error : new Error('Unknown error'));
  }
};

/**
 * シナリオ分類ごとの全体件数を取得する
 */
export const getScenarioCategoryCounts = async (
  userId: string | null,
): Promise<Result<Record<keyof ScenarioCategoryCounts, number | null>>> => {
  try {
    const supabase = await createDbClient();
    const { count: allCount, error: allError } = await supabase
      .from('scenarios')
      .select('*', { count: 'exact' })
      .limit(0);

    if (allError) {
      return err(new Error(allError.message));
    }

    const all = allCount ?? 0;
    if (isNil(userId)) {
      return ok({ all, fav: null, played: null, unplayed: null });
    }

    const [favoriteResult, playedResult] = await Promise.all([
      supabase
        .from('user_scenario_preferences')
        .select('*', { count: 'exact' })
        .limit(0)
        .eq(PREFERENCE_COLUMNS.userId, userId)
        .eq(PREFERENCE_COLUMNS.isLike, true),
      supabase
        .from('user_scenario_preferences')
        .select('*', { count: 'exact' })
        .limit(0)
        .eq(PREFERENCE_COLUMNS.userId, userId)
        .eq(PREFERENCE_COLUMNS.isPlayed, true),
    ]);

    if (favoriteResult.error) {
      return err(new Error(favoriteResult.error.message));
    }

    if (playedResult.error) {
      return err(new Error(playedResult.error.message));
    }

    const fav = favoriteResult.count ?? 0;
    const played = playedResult.count ?? 0;
    return ok({ all, fav, played, unplayed: all - played });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 指定したシナリオのうち、ユーザーがお気に入りに登録した ID を取得する。 */
const getFavoriteScenarioIds = async (
  userId: PreferenceUserId,
  scenarioIds: ScenarioCardData['scenarioId'][],
): Promise<Result<ScenarioCardData['scenarioId'][]>> => {
  if (scenarioIds.length === 0) return ok([]);

  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('user_scenario_preferences')
      .select(PREFERENCE_COLUMNS.scenarioId)
      .eq(PREFERENCE_COLUMNS.userId, userId)
      .eq(PREFERENCE_COLUMNS.isLike, true)
      .in(PREFERENCE_COLUMNS.scenarioId, scenarioIds);

    if (!isNil(error)) return err(new Error(error.message));

    return ok((data ?? []).map((row) => row.scenario_id));
  } catch (error) {
    return err(error instanceof Error ? error : new Error('Unknown error'));
  }
};

/** お気に入りの状態を確認できなかったことを付ける。 */
export const withUnknownFavorites = <T extends object>(
  scenarios: readonly T[],
) => scenarios.map((scenario) => ({ ...scenario, isFavorite: null }));

/** シナリオに閲覧者のお気に入り状態を付与する。取得エラー時は、未登録と区別して null にする。 */
export const withScenarioFavorites = async <
  T extends Pick<ScenarioCardData, 'scenarioId'>,
>(
  scenarios: readonly T[],
  userId: PreferenceUserId | null,
): Promise<
  (Omit<T, 'isFavorite'> & Pick<ScenarioCardData, 'isFavorite'>)[]
> => {
  const favorites = isNil(userId)
    ? ok([])
    : await getFavoriteScenarioIds(
        userId,
        scenarios.map(({ scenarioId }) => scenarioId),
      );

  if (!favorites.success) {
    getAppLogger(['app', 'scenarios'])
      .error`お気に入りの取得に失敗しました ${favorites.error}`;
    return withUnknownFavorites(scenarios);
  }

  const favoriteIds = new Set(favorites.data);
  return scenarios.map((scenario) => ({
    ...scenario,
    isFavorite: favoriteIds.has(scenario.scenarioId),
  }));
};

/**
 * シナリオをIDで取得する
 */
export const getScenarioById = async (
  id: string,
): Promise<Result<ScenarioWithRelations | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenarios')
      .select(
        '*, system:scenario_systems(*), scenarioTags:scenario_tags(tag:tags(*))',
      )
      .eq('scenario_id', id)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    return ok(
      data
        ? (camelCaseKeys(
            data as Record<string, unknown>,
          ) as ScenarioWithRelations)
        : null,
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 全システムを取得する
 */
export const getAllSystems = async (): Promise<Result<ScenarioSystem[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenario_systems')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      return err(new Error(error.message));
    }

    return ok(
      (data ?? []).map(
        (s) => camelCaseKeys(s as Record<string, unknown>) as ScenarioSystem,
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 全タグを取得する
 */
export const getAllTags = async (): Promise<Result<Tag[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('tags')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      return err(new Error(error.message));
    }

    return ok(
      (data ?? []).map(
        (s) => camelCaseKeys(s as Record<string, unknown>) as Tag,
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 同じシステムの同じ名前のシナリオの ID。無ければ null。 */
export const checkScenarioNameDuplicate = async (params: {
  name: string;
  scenarioSystemId: string;
}): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenarios')
      .select('scenario_id')
      .eq('scenario_system_id', params.scenarioSystemId)
      .eq('name', params.name)
      .limit(1)
      .maybeSingle();
    if (!isNil(error)) return err(new Error(error.message));
    return ok(data?.scenario_id ?? null);
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('シナリオ名の重複を確認できませんでした'),
    );
  }
};

/** 同じ配布URLのシナリオの ID。無ければ null。末尾の / の有無は区別しない。 */
export const checkDistributeUrlDuplicate = async (
  distributeUrl: string,
): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenarios')
      .select('scenario_id')
      .eq('distribute_url', normalizeDistributeUrl(distributeUrl))
      .limit(1)
      .maybeSingle();
    if (!isNil(error)) return err(new Error(error.message));
    return ok(data?.scenario_id ?? null);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('配布URLの重複を確認できませんでした'),
    );
  }
};

/** 登録と編集の関数に渡す引数。空の項目は省き、DB 側の既定（値なし）に任せる。 */
const toScenarioArgs = (
  scenarioId: string,
  {
    author,
    description,
    minPlayer,
    maxPlayer,
    minPlaytime,
    maxPlaytime,
    scenarioImageUrl,
    distributeUrl,
    ...input
  }: ScenarioInput,
) => ({
  p_scenario_id: scenarioId,
  p_name: input.name,
  p_scenario_system_id: input.scenarioSystemId,
  p_handout_type: input.handoutType,
  ...(isNil(author) ? {} : { p_author: author }),
  ...(isNil(description) ? {} : { p_description: description }),
  ...(isNil(minPlayer) ? {} : { p_min_player: minPlayer }),
  ...(isNil(maxPlayer) ? {} : { p_max_player: maxPlayer }),
  ...(isNil(minPlaytime) ? {} : { p_min_playtime: minPlaytime }),
  ...(isNil(maxPlaytime) ? {} : { p_max_playtime: maxPlaytime }),
  ...(isNil(scenarioImageUrl)
    ? {}
    : { p_scenario_image_url: scenarioImageUrl }),
  ...(isNil(distributeUrl)
    ? {}
    : { p_distribute_url: normalizeDistributeUrl(distributeUrl) }),
  p_tag_ids: input.tagIds,
});

/**
 * シナリオとタグを、操作した利用者のものとして1つのトランザクションで保存する。
 * 同じ ID のシナリオが既に本人のものとしてあれば、応答が届かずに送り直したものなので、成功にする。
 */
export const createScenario = async (
  scenarioId: string,
  userId: string,
  input: ScenarioInput,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc(
      'create_scenario',
      toScenarioArgs(scenarioId, input),
    );
    if (isNil(error)) return ok(undefined);
    const isIdTaken = isUniqueViolation(error, 'scenarios_pkey');
    // 上限は ID の重なりより先に確かめられるので、上限で断られたときも、登録済みの送り直しかを見る
    if (!isIdTaken && !isLimitExceeded(error))
      return err(new Error(error.message));

    const { data: sent, error: sentError } = await supabase
      .from('scenarios')
      .select('scenario_id')
      .eq('scenario_id', scenarioId)
      .eq('created_by_id', userId)
      .maybeSingle();
    if (!isNil(sentError)) return err(new Error(sentError.message));
    if (!isNil(sent)) return ok(undefined);
    return err(
      isIdTaken ? idTakenError() : userFacingError(SCENARIO_LIMIT_MESSAGE),
    );
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error(SCENARIO_CREATE_FAILED_MESSAGE),
    );
  }
};

/**
 * シナリオの全項目とタグを、1つのトランザクションで置き換える。
 * keepsImage なら、表紙の画像は今の値のままにする。
 * 登録者か運営であることは DB の関数が確かめる。変更前の表紙の画像の URL を返す。
 */
export const updateScenario = async (
  scenarioId: string,
  { keepsImage, ...input }: ScenarioUpdateInput,
): Promise<Result<{ previousImageUrl: string | null }>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc('update_scenario', {
      ...toScenarioArgs(scenarioId, input),
      p_keeps_image: keepsImage,
    });
    if (!isNil(error)) return err(new Error(error.message));
    return ok({ previousImageUrl: data });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error(SCENARIO_UPDATE_FAILED_MESSAGE),
    );
  }
};

/** この文字列を含む表紙の画像の URL を、どれかのシナリオが使っているか。 */
export const isScenarioImageUsed = async (
  imageKey: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenarios')
      .select('scenario_id')
      .like('scenario_image_url', `%${imageKey}%`)
      .limit(1);
    if (!isNil(error)) return err(new Error(error.message));
    return ok(isNil(data) || data.length > 0);
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('画像の使われ方を確認できませんでした'),
    );
  }
};
