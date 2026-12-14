import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type {
  CreateScenarioInput,
  ScenarioCardData,
  ScenarioCategoryCounts,
  ScenarioSystem,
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

const MINUTES_PER_HOUR = 60;

const PREFERENCE_COLUMNS = {
  userId: 'user_id',
  isLike: 'is_like',
  scenarioId: 'scenario_id',
  isPlayed: 'is_played',
} as const;

/** 件数を取得できなかったときの値。件数は補助的な表示なので、一覧の表示は止めない */
export const UNKNOWN_CATEGORY_COUNTS: ScenarioCategoryCounts = {
  all: null,
  fav: null,
  played: null,
  unplayed: null,
};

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
    const { playerCount, playtime, category } = params;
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
      ...(isNil(playerCount)
        ? {}
        : {
            p_player_min: playerCount.min,
            p_player_max: playerCount.max,
          }),
      ...(isNil(playtime)
        ? {}
        : {
            p_playtime_min_minutes: playtime.min * MINUTES_PER_HOUR,
            p_playtime_max_minutes: playtime.max * MINUTES_PER_HOUR,
          }),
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
): Promise<Result<ScenarioCategoryCounts>> => {
  try {
    const supabase = await createDbClient();
    const { count: allCount, error: allError } = await supabase
      .from('scenarios')
      .select('*', { count: 'exact', head: true });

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
        .select('*', { count: 'exact', head: true })
        .eq(PREFERENCE_COLUMNS.userId, userId)
        .eq(PREFERENCE_COLUMNS.isLike, true),
      supabase
        .from('user_scenario_preferences')
        .select('*', { count: 'exact', head: true })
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

/** シナリオに閲覧者のお気に入り状態を付与し、取得エラー時は未登録として表示する。 */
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
  }

  const favoriteIds = new Set(favorites.success ? favorites.data : []);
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

/**
 * Supabase Auth UIDでユーザーを取得する
 */
export const getUserByAuthUserId = async (
  authUserId: string,
): Promise<Result<{ userId: string; role: string } | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id, role')
      .eq('auth_user_id', authUserId)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    return ok(data ? { userId: data.user_id, role: data.role } : null);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('ユーザーの取得に失敗しました'),
    );
  }
};

/**
 * 同一システム内でシナリオ名が重複しているかチェック
 */
export const checkScenarioNameDuplicate = async (params: {
  name: string;
  scenarioSystemId: string;
}): Promise<Result<{ isDuplicate: boolean; existingScenarioId?: string }>> => {
  try {
    const supabase = await createDbClient();
    const { data: existing } = await supabase
      .from('scenarios')
      .select('scenario_id')
      .eq('scenario_system_id', params.scenarioSystemId)
      .eq('name', params.name)
      .maybeSingle();

    if (existing) {
      return ok({
        isDuplicate: true,
        existingScenarioId: existing.scenario_id,
      });
    }

    return ok({ isDuplicate: false });
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('シナリオ名の重複チェックに失敗しました'),
    );
  }
};

/**
 * 配布URLが重複しているかチェック
 */
export const checkDistributeUrlDuplicate = async (params: {
  distributeUrl?: string;
}): Promise<
  Result<{
    isDuplicate: boolean;
    existingScenarioId?: string;
    existingScenarioName?: string;
  }>
> => {
  try {
    if (isNil(params.distributeUrl)) {
      return ok({ isDuplicate: false });
    }

    const normalizedUrl = params.distributeUrl.replace(/\/+$/, '');

    const supabase = await createDbClient();
    const { data: existing } = await supabase
      .from('scenarios')
      .select('scenario_id, name')
      .eq('distribute_url', normalizedUrl)
      .maybeSingle();

    if (existing) {
      return ok({
        isDuplicate: true,
        existingScenarioId: existing.scenario_id,
        existingScenarioName: existing.name,
      });
    }

    return ok({ isDuplicate: false });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('配布URLの重複チェックに失敗しました'),
    );
  }
};

/**
 * シナリオを作成する
 */
export const createScenario = async (
  input: CreateScenarioInput,
  userId: string,
): Promise<Result<{ scenarioId: string }>> => {
  try {
    const supabase = await createDbClient();

    const normalizedDistributeUrl = !isNil(input.distributeUrl)
      ? input.distributeUrl.replace(/\/+$/, '')
      : null;

    const scenarioId = ulid();

    const { error: insertError } = await supabase.from('scenarios').insert({
      scenario_id: scenarioId,
      name: input.name,
      scenario_system_id: input.scenarioSystemId,
      handout_type: input.handoutType,
      author: input.author ?? null,
      description: input.description ?? null,
      min_player: input.minPlayer ?? null,
      max_player: input.maxPlayer ?? null,
      min_playtime: input.minPlaytime ?? null,
      max_playtime: input.maxPlaytime ?? null,
      scenario_image_url: input.scenarioImageUrl ?? null,
      distribute_url: normalizedDistributeUrl,
      created_by_id: userId,
      source_type: input.sourceType ?? 'manual',
      source_url: input.sourceUrl ?? null,
      source_fetched_at: input.sourceFetchedAt ?? null,
    });

    if (insertError) {
      return err(new Error('シナリオの作成に失敗しました'));
    }

    // タグがある場合は紐付け
    if (!isNil(input.tagIds) && input.tagIds.length > 0) {
      await supabase.from('scenario_tags').insert(
        input.tagIds.map((tagId) => ({
          scenario_id: scenarioId,
          tag_id: tagId,
        })),
      );
    }

    return ok({ scenarioId });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('シナリオの作成に失敗しました'),
    );
  }
};
