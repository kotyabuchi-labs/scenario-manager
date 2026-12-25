'use server';

import { getScenarioById, searchScenarios } from '../../scenarios/adapter';
import { createSession } from './adapter';
import { SESSION_CREATE_FAILED_MESSAGE, sessionFormSchema } from './schema';
import {
  MEMBER_SEARCH_FAILED,
  MEMBER_SEARCH_FAILED_MESSAGE,
  SCENARIO_SEARCH_FAILED,
  SCENARIO_SEARCH_FAILED_MESSAGE,
  SMART_FILTER_FAILED_MESSAGE,
} from './searchFailedMessages';

import { revalidateSession } from '@/app/(main)/sessions/revalidateSession';
import { toActionFailure } from '@/lib/actionFailure';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { saveFailureMessage } from '@/lib/saveFailureMessage';
import { containsFilter, quoteFilterValue } from '@/lib/supabase/filterValue';
import { createClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { ScenarioWithRelations } from '@/app/(main)/scenarios/interface';
import type { Database } from '@/db/types';
import type { ActionFailure } from '@/lib/actionFailure';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type { ScenarioSummary } from './interface';
import type { SessionFormValues } from './schema';

const logger = getAppLogger(['app', 'sessions']);

type UserRow = Database['public']['Tables']['users']['Row'];

/** ユーザー検索結果の型 */
export type UserSummary = Pick<
  UserRow,
  'user_id' | 'user_name' | 'nickname' | 'image'
>;

type CreateSessionActionResult = {
  gameSessionId: string;
};

/**
 * セッションを作成するServer Action
 *
 * 要件: requirements-session-flow.md Section 3
 * - US-S101: シナリオ未定でも募集可能
 * - US-S102: 日程未定でも募集可能
 * - US-S103: 人数未定でも募集可能
 */
export const createSessionAction = async (
  input: SessionFormValues,
): Promise<Result<CreateSessionActionResult, SaveFailure>> => {
  const user = await getCurrentUserId();
  if (!user.success) return user;

  const parsed = sessionFormSchema.safeParse(input);
  if (!parsed.success) {
    return err({
      message: parsed.error.issues[0]?.message ?? SESSION_CREATE_FAILED_MESSAGE,
    });
  }

  const createResult = await createSession(parsed.data, user.data);
  if (!createResult.success) {
    logger.error`セッションを作成できませんでした: ${createResult.error}`;
    return err(
      toActionFailure(createResult.error, SESSION_CREATE_FAILED_MESSAGE),
    );
  }

  // キャッシュの再検証
  revalidateSession(createResult.data.gameSessionId);

  return ok({ gameSessionId: createResult.data.gameSessionId });
};

/**
 * ユーザーを名前で検索するServer Action
 *
 * セキュリティ:
 * - 認証必須
 * - 2文字未満のクエリは空配列を即座に返す（ユーザー列挙攻撃の防止）
 * - 上限10件
 */
export const searchUsersAction = async (
  query: string,
): Promise<Result<UserSummary[], ActionFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err({
      message: saveFailureMessage(MEMBER_SEARCH_FAILED, viewer.error),
    });
  }

  if (query.length < 2) {
    return ok([]);
  }

  const supabase = await createClient();
  const { operator, pattern } = containsFilter(query);
  const filter = `${operator}.${quoteFilterValue(pattern)}`;

  const { data, error } = await supabase
    .from('users')
    .select('user_id, user_name, nickname, image')
    .or(`user_name.${filter},nickname.${filter}`)
    .limit(10);

  if (error) {
    logger.error`招待する利用者を検索できませんでした: ${error}`;
    return err({ message: MEMBER_SEARCH_FAILED_MESSAGE });
  }

  return ok(data);
};

const toScenarioSummary = (
  scenario: ScenarioWithRelations,
): ScenarioSummary => ({
  scenarioId: scenario.scenarioId,
  name: scenario.name,
  author: scenario.author,
  minPlayer: scenario.minPlayer,
  maxPlayer: scenario.maxPlayer,
  minPlaytime: scenario.minPlaytime,
  maxPlaytime: scenario.maxPlaytime,
  handoutType: scenario.handoutType,
  scenarioImageUrl: scenario.scenarioImageUrl,
  systemName: scenario.system.name,
  systemColor: scenario.system.color,
});

/**
 * セッション作成フォーム用のシナリオ検索Server Action
 *
 * 既存の `searchScenarios` を内部で呼び出し、
 * 結果を `ScenarioSummary[]` に変換して返す。
 */
export const searchScenariosForSessionAction = async (params: {
  scenarioName?: string;
  systemId?: string;
  scenarioId?: string;
  smartFilters?: {
    unplayedByPlayers: boolean;
    canKeeper: boolean;
    ownedByMembers: boolean;
  };
  invitedMembers?: Array<{
    userId: string;
    participantType: 'PLAYER' | 'SPECTATOR' | 'KEEPER';
  }>;
}): Promise<Result<ScenarioSummary[], ActionFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) {
    return err({
      message: saveFailureMessage(SCENARIO_SEARCH_FAILED, viewer.error),
    });
  }

  if (params.scenarioId) {
    const scenarioResult = await getScenarioById(params.scenarioId);
    if (!scenarioResult.success) {
      logger.error`シナリオを ID で検索できませんでした: ${scenarioResult.error}`;
      return err({ message: SCENARIO_SEARCH_FAILED_MESSAGE });
    }

    if (!scenarioResult.data) {
      return ok([]);
    }

    return applySmartFilters(
      [toScenarioSummary(scenarioResult.data)],
      params.smartFilters,
      params.invitedMembers ?? [],
    );
  }

  const searchParams = {
    ...(params.scenarioName ? { scenarioName: params.scenarioName } : {}),
    ...(params.systemId ? { systemIds: [params.systemId] } : {}),
  };

  const result = await searchScenarios(searchParams, 'newest', 20, 0);

  if (!result.success) {
    logger.error`セッションに使うシナリオを検索できませんでした: ${result.error}`;
    return err({ message: SCENARIO_SEARCH_FAILED_MESSAGE });
  }

  return applySmartFilters(
    result.data.scenarios.map(toScenarioSummary),
    params.smartFilters,
    params.invitedMembers ?? [],
  );
};

/** メンバーのプレイ状況で絞り込む。状況を取得できなければ、絞り込んでいない結果を返さずに失敗にする。 */
const applySmartFilters = async (
  scenarios: ScenarioSummary[],
  filters:
    | {
        unplayedByPlayers: boolean;
        canKeeper: boolean;
        ownedByMembers: boolean;
      }
    | null
    | undefined,
  invitedMembers: Array<{
    userId: string;
    participantType: 'PLAYER' | 'SPECTATOR' | 'KEEPER';
  }>,
): Promise<Result<ScenarioSummary[], ActionFailure>> => {
  if (!filters) return ok(scenarios);
  if (scenarios.length === 0) return ok(scenarios);
  if (
    !filters.unplayedByPlayers &&
    !filters.canKeeper &&
    !filters.ownedByMembers
  ) {
    return ok(scenarios);
  }

  const playerIds = Array.from(
    new Set(
      invitedMembers
        .filter((m) => m.participantType === 'PLAYER')
        .map((m) => m.userId),
    ),
  );
  const keeperIds = Array.from(
    new Set(
      invitedMembers
        .filter((m) => m.participantType === 'KEEPER')
        .map((m) => m.userId),
    ),
  );
  const memberIds = Array.from(new Set(invitedMembers.map((m) => m.userId)));

  const preferenceUserIds = new Set<string>();
  if (filters.unplayedByPlayers) {
    for (const id of playerIds) preferenceUserIds.add(id);
  }
  if (filters.ownedByMembers) {
    for (const id of memberIds) preferenceUserIds.add(id);
  }
  if (filters.canKeeper) {
    for (const id of keeperIds) preferenceUserIds.add(id);
  }

  const prefMap = new Map<
    string,
    Map<
      string,
      { is_played: boolean; can_keeper: boolean; had_scenario: boolean }
    >
  >();

  if (preferenceUserIds.size > 0) {
    const supabase = await createClient();
    const scenarioIds = scenarios.map((s) => s.scenarioId);
    const { data: preferences, error } = await supabase
      .from('user_scenario_preferences')
      .select('scenario_id, user_id, is_played, can_keeper, had_scenario')
      .in('scenario_id', scenarioIds)
      .in('user_id', Array.from(preferenceUserIds));

    if (error) {
      logger.error`メンバーのプレイ状況を取得できませんでした: ${error}`;
      return err({ message: SMART_FILTER_FAILED_MESSAGE });
    }

    for (const pref of preferences) {
      const scenarioId = pref.scenario_id;
      const userId = pref.user_id;
      const current = prefMap.get(scenarioId) ?? new Map();
      current.set(userId, {
        is_played: pref.is_played,
        can_keeper: pref.can_keeper,
        had_scenario: pref.had_scenario,
      });
      prefMap.set(scenarioId, current);
    }
  }

  const getPref = (scenarioId: string, userId: string) =>
    prefMap.get(scenarioId)?.get(userId) ?? null;

  const filtered = scenarios.filter((scenario) => {
    const scenarioId = scenario.scenarioId;

    if (filters.unplayedByPlayers && playerIds.length > 0) {
      // preference レコードが存在しない場合は「未プレイ」として扱う（is_played のデフォルトは false）
      const allUnplayed = playerIds.every((userId) => {
        const pref = getPref(scenarioId, userId);
        return !(pref?.is_played ?? false);
      });
      if (!allUnplayed) return false;
    }

    if (filters.ownedByMembers && memberIds.length > 0) {
      const anyOwned = memberIds.some((userId) => {
        const pref = getPref(scenarioId, userId);
        return pref?.had_scenario === true;
      });
      if (!anyOwned) return false;
    }

    if (filters.canKeeper && keeperIds.length > 0) {
      const anyKeeperCan = keeperIds.some((userId) => {
        const pref = getPref(scenarioId, userId);
        return pref?.can_keeper === true;
      });
      if (!anyKeeperCan) return false;
    }

    return true;
  });
  return ok(filtered);
};
