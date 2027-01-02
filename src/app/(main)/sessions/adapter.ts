import { millisecondsInDay } from 'date-fns/constants';
import { groupBy, isNil } from 'ramda';

import { getCalendarRange, isCalendarMonthInRange } from './calendarRange';
import { aggregateHistoryOverview } from './historyOverview';
import { countConfirmedParticipants } from './participantCount';
import { PUBLIC_SEARCH_PHASES } from './publicSearchPhases';
import { getSessionCardActionLabel } from './sessionCardAction';

import {
  ParticipantStatuses,
  ParticipantTypes,
  SchedulePhases,
  SessionPhases,
  SessionVisibilities,
} from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';
import { fromEpochMs, getTokyoDayStart, parseTimestamp } from '@/lib/dateTime';
import { getSessionActionData } from '@/lib/getSessionActionData';
import { getAppLogger } from '@/lib/logger';
import {
  compareSessionSchedules,
  getConfirmedTimeBlocks,
  getUpcomingSessionSchedule,
} from '@/lib/sessionSchedule';
import { containsFilter, quoteFilterValue } from '@/lib/supabase/filterValue';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { userNickname, WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';
import { err, ok, type Result } from '@/types/result';

import type { QueryData } from '@supabase/supabase-js';
import type { Database } from '@/db/types';
import type { SessionScheduleRow } from '@/lib/sessionSchedule';
import type {
  CalendarAvailabilityData,
  CalendarData,
  GameScheduleTimeBlock,
  HistoryEntry,
  HistoryOverview,
  HistoryOverviewSessionDetails,
  HistorySession,
  HistorySortOption,
  NextUpcomingSession,
  PublicSearchParams,
  PublicSearchResult,
  PublicSession,
  PublicSortOption,
  RoleFilterValue,
  ScenarioSystem,
  SearchResult,
  StatusFilterValue,
  UpcomingSession,
  UpcomingSessionPage,
  UpcomingSortOption,
} from './interface';
import type { UpcomingListGroup } from './upcomingGroups';

const logger = getAppLogger(['app', 'sessions']);

/**
 * 募集中・準備中のセッションを検索する。
 *
 * 主催者で絞ったとき（keeperId・followerId）だけ、閲覧者が読めるフォロワーのみのセッションも含める。
 */
export const searchPublicSessions = async (
  params: PublicSearchParams,
  sort: PublicSortOption = 'date_asc',
  limit = 20,
  offset = 0,
): Promise<Result<PublicSearchResult>> => {
  try {
    if ((params.systemIds?.length ?? 0) > QUERY_ID_CHUNK)
      return err(new Error('システム条件が多すぎます'));
    const targetPhases = params.phases ?? PUBLIC_SEARCH_PHASES;
    if (targetPhases.length === 0) return ok({ sessions: [], totalCount: 0 });
    const supabase = await createDbClient();
    const keyword = params.scenarioName;
    const hasKeyword = !isNil(keyword) && keyword.trim() !== '';
    const { keeperId, followerId, systemIds } = params;
    // フォローの表は未ログインでは読めないので、絞るときだけ結ぶ。
    const organizerRelation = isNil(followerId)
      ? 'users!game_sessions_organizer_id_fkey(user_id)'
      : 'users!game_sessions_organizer_id_fkey!inner(user_id, user_follows!user_follows_followee_id_fkey!inner(follower_id))';
    const isOrganizerSpecified = !isNil(keeperId) || !isNil(followerId);
    // 主催者で絞ったときは、シナリオ未登録のセッションも含める。
    const scenarioRelation =
      !isOrganizerSpecified || (systemIds?.length ?? 0) > 0
        ? 'scenarios!inner'
        : 'scenarios';

    // 開催日と並び順を除いた条件。日程が未定の募集を数えるときにも使う
    const buildQuery = () => {
      let query = supabase
        .from('game_sessions')
        .select(
          `
        game_session_id, session_name, session_phase, scenario_id, created_at,
        session_description, is_beginner_friendly,
        max_participant_count, remaining_seat_count, visibility,
        schedule_date, schedule_phase, created_by_id, keeper_id,
        creator:users!game_sessions_created_by_id_fkey(nickname),
        scenario:${scenarioRelation}(
          scenario_id, name, min_playtime, max_playtime,
          scenario_system_id,
          system:scenario_systems!inner(name, color)
        ),
        followed_organizer:${organizerRelation},
        keyword_scenario:scenarios(),
        keeper_participant:session_participants(user_id)
      ` as const,
          { count: 'exact' },
        )
        .in('session_phase', targetPhases)
        // 主催者で絞らない検索には、閲覧者が誰でも全体公開のセッションだけを出す。
        .in(
          'visibility',
          isOrganizerSpecified
            ? [
                SessionVisibilities.PUBLIC.value,
                SessionVisibilities.FOLLOWERS_ONLY.value,
              ]
            : [SessionVisibilities.PUBLIC.value],
        );

      if (!isNil(followerId)) {
        query = query.eq(
          'followed_organizer.user_follows.follower_id' as string,
          followerId,
        );
      }

      if (!isNil(keeperId)) {
        // 作成後に決まった GM は keeper_id に入らないので、確定した GM の参加者も見る。
        query = query
          .eq('keeper_participant.user_id', keeperId)
          .eq(
            'keeper_participant.participant_type',
            ParticipantTypes.KEEPER.value,
          )
          .eq(
            'keeper_participant.participant_status',
            ParticipantStatuses.CONFIRMED.value,
          )
          .or(
            `keeper_id.eq.${quoteFilterValue(keeperId)},keeper_participant.not.is.null`,
          );
      }

      // システムIDフィルタ
      if (!isNil(params.systemIds) && params.systemIds.length > 0) {
        query = query.in(
          'scenario.scenario_system_id' as string,
          params.systemIds,
        );
      }

      if (hasKeyword) {
        const { operator, pattern } = containsFilter(keyword);
        // or() の引用符内で、パターンのバックスラッシュと引用符を保持する。
        const quotedPattern = quoteFilterValue(pattern);

        // 検索専用の空の埋め込みを使い、表示用のシナリオとシステム条件を保つ。
        query = query
          .filter('keyword_scenario.name', operator, pattern)
          .or(
            `session_name.${operator}.${quotedPattern},session_description.${operator}.${quotedPattern},keyword_scenario.not.is.null`,
          );
      }

      return query;
    };
    let query = buildQuery();
    const isDateFiltered = !isNil(params.dateFrom) || !isNil(params.dateTo);

    if (params.dateFrom) {
      query = query.gte(
        'schedule_date',
        getTokyoDayStart(params.dateFrom.toISOString().slice(0, 10)),
      );
    }
    if (params.dateTo) {
      const nextDay = fromEpochMs(params.dateTo.getTime() + millisecondsInDay);
      query = query.lt(
        'schedule_date',
        getTokyoDayStart(nextDay.toISOString().slice(0, 10)),
      );
    }

    // ソート
    switch (sort) {
      case 'date_asc':
        query = query.order('schedule_date', {
          ascending: true,
          nullsFirst: false,
        });
        break;
      case 'created_desc':
        query = query.order('created_at', { ascending: false });
        break;
      case 'seats_desc':
        query = query
          .order('remaining_seat_count', { ascending: false })
          .order('created_at', { ascending: false });
        break;
    }

    query = query
      .order('game_session_id', { ascending: true })
      .range(offset, offset + limit - 1);

    const [{ data: result, error, count }, undated] = await Promise.all([
      query,
      isDateFiltered && offset === 0
        ? buildQuery().is('schedule_date', null).limit(0)
        : null,
    ]);

    if (error) {
      return err(new Error(error.message));
    }
    if (!isNil(undated?.error)) return err(new Error(undated.error.message));

    const totalCount = count ?? 0;

    const sessionIds = (result ?? []).map((s) => s.game_session_id);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const blocksResult = user
      ? await getScheduleBlocks(supabase, sessionIds)
      : ok(
          new Map<string, Pick<GameScheduleTimeBlock, 'startAt' | 'endAt'>[]>(),
        );
    if (!blocksResult.success) return blocksResult;

    const [keepersResult, participantsResult] = await Promise.all([
      // 作成後のGM参加も反映するため、確定済みの参加者から判定する。
      supabase
        .from('session_participants')
        .select('session_id, user_id, user:users(nickname)')
        .in('session_id', sessionIds)
        .eq('participant_type', ParticipantTypes.KEEPER.value)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
        .order('user_id', { ascending: true }),
      // カードの人数は定員に含まれる確定済みのGM・PLのみ数える。
      supabase
        .from('session_participants')
        .select('session_id')
        .in('session_id', sessionIds)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
        .in('participant_type', [
          ParticipantTypes.KEEPER.value,
          ParticipantTypes.PLAYER.value,
        ]),
    ]);
    if (keepersResult.error) return err(new Error(keepersResult.error.message));
    if (participantsResult.error)
      return err(new Error(participantsResult.error.message));

    const keepersBySession = groupBy(
      ({ session_id }) => session_id,
      keepersResult.data,
    );
    const countMap = new Map<string, number>();
    for (const p of participantsResult.data) {
      countMap.set(p.session_id, (countMap.get(p.session_id) ?? 0) + 1);
    }

    const sessions: PublicSession[] = (result ?? []).map((session) => {
      const scenario = session.scenario;
      const keepers = keepersBySession[session.game_session_id] ?? [];
      const keeper =
        keepers.find(({ user_id }) => user_id === session.keeper_id) ??
        keepers[0];

      return {
        gameSessionId: session.game_session_id,
        sessionName: session.session_name,
        sessionDescription: session.session_description,
        isBeginnerFriendly: session.is_beginner_friendly,
        visibility: session.visibility,
        sessionPhase: session.session_phase,
        scenarioId: session.scenario_id ?? '',
        scenarioName: scenario?.name ?? '',
        systemName: scenario?.system?.name ?? '',
        systemColor: scenario?.system?.color ?? null,
        scheduleDate: session.schedule_date ?? null,
        scheduleTimeBlocks: getConfirmedTimeBlocks(
          session.schedule_phase,
          blocksResult.data.get(session.game_session_id) ?? [],
        ),
        schedulePhase: session.schedule_phase ?? null,
        organizerName:
          (isNil(keeper) ? session.creator : keeper.user)?.nickname ??
          WITHDRAWN_USER_NAME,
        isKeeperUndecided: isNil(keeper),
        participantCount:
          session.max_participant_count === 0
            ? (countMap.get(session.game_session_id) ?? 0)
            : Math.max(
                0,
                session.max_participant_count - session.remaining_seat_count,
              ),
        maxPlayer:
          session.max_participant_count === 0
            ? null
            : session.max_participant_count,
        remainingSeatCount:
          session.max_participant_count === 0
            ? null
            : session.remaining_seat_count,
        minPlaytime: scenario?.min_playtime ?? null,
        maxPlaytime: scenario?.max_playtime ?? null,
        createdAt: session.created_at,
      };
    });

    return ok({
      sessions,
      totalCount,
      ...(isNil(undated) ? {} : { undatedCount: undated.count ?? 0 }),
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 参加予定セッションを取得
 */
const SCOPE_PAGE_SIZE = 1000;

/** 閲覧者の主催・参加関係を上限に依存せず収集する。 */
const getSessionScope = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  userId: string,
) => {
  const participants: Pick<
    Database['public']['Tables']['session_participants']['Row'],
    'session_id' | 'participant_type' | 'participant_status'
  >[] = [];
  const managedRoles = new Map<
    string,
    { isOrganizer: boolean; isKeeper: boolean }
  >();
  for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('session_participants')
      .select('session_id, participant_type, participant_status')
      .eq('user_id', userId)
      .neq('participant_status', ParticipantStatuses.WITHDRAWN.value)
      .order('session_id', { ascending: true })
      .range(offset, offset + SCOPE_PAGE_SIZE - 1);
    if (error) return err(new Error(error.message));
    participants.push(...data);
    if (data.length < SCOPE_PAGE_SIZE) break;
  }
  for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('game_sessions')
      .select('game_session_id, created_by_id, keeper_id')
      .contains('manager_ids', [userId])
      .order('game_session_id', { ascending: true })
      .range(offset, offset + SCOPE_PAGE_SIZE - 1);
    if (error) return err(new Error(error.message));
    for (const row of data) {
      managedRoles.set(row.game_session_id, {
        isOrganizer: row.created_by_id === userId,
        isKeeper: row.keeper_id === userId,
      });
    }
    if (data.length < SCOPE_PAGE_SIZE) break;
  }
  const sessionIds = [
    ...new Set([
      ...managedRoles.keys(),
      ...participants.map(({ session_id }) => session_id),
    ]),
  ];
  return ok({ participants, managedRoles, sessionIds });
};

/** 表示対象の確定日程をRLSの範囲で一括取得する。 */
const getScheduleBlocks = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  sessionIds: string[],
) => {
  const bySession = new Map<
    string,
    Pick<GameScheduleTimeBlock, 'startAt' | 'endAt'>[]
  >();
  for (const ids of chunkIds(sessionIds)) {
    for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('game_schedule_time_blocks')
        .select('session_id, start_at, end_at')
        .in('session_id', ids)
        .order('start_at', { ascending: true })
        .order('game_schedule_time_block_id', { ascending: true })
        .range(offset, offset + SCOPE_PAGE_SIZE - 1);
      if (error) return err(new Error(error.message));
      for (const row of data) {
        const blocks = bySession.get(row.session_id) ?? [];
        blocks.push({ startAt: row.start_at, endAt: row.end_at });
        bySession.set(row.session_id, blocks);
      }
      if (data.length < SCOPE_PAGE_SIZE) break;
    }
  }
  return ok(bySession);
};

const QUERY_ID_CHUNK = 100;

const upcomingSessionPhases = [
  SessionPhases.RECRUITING.value,
  SessionPhases.PREPARATION.value,
  SessionPhases.IN_PROGRESS.value,
];

const chunkIds = (ids: string[]) => {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += QUERY_ID_CHUNK)
    chunks.push(ids.slice(i, i + QUERY_ID_CHUNK));
  return chunks;
};

/** 主催または参加確定済みのセッションから、JST の今日以降の最初の確定日程を取得する。 */
export const getNextUpcomingSession = async (
  userId: string,
  today: string,
): Promise<Result<NextUpcomingSession | null>> => {
  try {
    const supabase = await createDbClient();
    const scope = await getSessionScope(supabase, userId);
    if (!scope.success) return scope;
    const { participants, managedRoles } = scope.data;
    const confirmedIds = participants
      .filter(
        (p) => p.participant_status === ParticipantStatuses.CONFIRMED.value,
      )
      .map((p) => p.session_id);
    const sessionIds = [...new Set([...managedRoles.keys(), ...confirmedIds])];
    let next: {
      gameSessionId: string;
      sessionName: string;
      schedule: SessionScheduleRow;
    } | null = null;

    for (const ids of chunkIds(sessionIds)) {
      const { data, error } = await supabase
        .from('game_sessions')
        .select('game_session_id, session_name, schedule_date')
        .in('game_session_id', ids)
        .in('session_phase', upcomingSessionPhases)
        .eq('schedule_phase', SchedulePhases.CONFIRMED.value);
      if (!isNil(error)) return err(new Error(error.message));
      if (isNil(data)) continue;
      const blocks = await getScheduleBlocks(
        supabase,
        data.map((session) => session.game_session_id),
      );
      if (!blocks.success) return blocks;

      for (const row of data) {
        const schedule = getUpcomingSessionSchedule(
          row.schedule_date,
          blocks.data.get(row.game_session_id) ?? [],
          today,
        );
        if (isNil(schedule)) continue;
        if (!isNil(next)) {
          const order = compareSessionSchedules(schedule, next.schedule);
          if (
            order > 0 ||
            (order === 0 && row.game_session_id >= next.gameSessionId)
          )
            continue;
        }
        next = {
          gameSessionId: row.game_session_id,
          sessionName: row.session_name,
          schedule,
        };
      }
    }

    if (isNil(next)) return ok(null);
    const { gameSessionId, sessionName, schedule } = next;
    const { date, startTime } = schedule;
    return ok({
      gameSessionId,
      sessionName,
      startsAt: isNil(startTime) ? date : `${date}T${startTime}:00+09:00`,
      today,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** ID分割ごとにDBで安定順に取得し、ページ境界前に全体順へマージする。 */
const getScopedSessionPage = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  sessionIds: string[],
  targetPhases: Database['public']['Enums']['session_phase'][],
  sort: UpcomingSortOption | HistorySortOption,
  group: UpcomingListGroup,
  history: boolean,
  limit: number,
  offset: number,
) => {
  const isUnscheduledGroup = group !== 'scheduled' && group !== 'all';
  const scopedPhases = targetPhases.filter((phase) => {
    if (group === 'adjusting') return phase !== SessionPhases.RECRUITING.value;
    if (group === 'recruiting') return phase === SessionPhases.RECRUITING.value;
    return true;
  });

  const makeQuery = (ids: string[]) => {
    let query = supabase
      .from('game_sessions')
      .select(`
      game_session_id, session_name, session_phase, schedule_phase, schedule_date, scenario_id,
      created_at, max_participant_count,
      scenario:scenarios(name, min_playtime, max_playtime, system:scenario_systems(name, color)),
      participants:session_participants(participant_status, participant_type)
    `)
      .in('game_session_id', ids)
      .in('session_phase', scopedPhases);
    if (group === 'scheduled') query = query.not('schedule_date', 'is', null);
    if (isUnscheduledGroup) query = query.is('schedule_date', null);
    if (sort === 'created_desc') {
      query = query.order('created_at', { ascending: false });
    } else if (isUnscheduledGroup) {
      query = query.order('created_at', { ascending: true });
    } else {
      const ascending = sort === 'date_asc';
      query = query
        .order('schedule_date', { ascending, nullsFirst: false })
        .order('created_at', { ascending });
    }
    return query.order('game_session_id', { ascending: true });
  };
  const makeCountQuery = (ids: string[]) => {
    const query = supabase
      .from('game_sessions')
      .select('game_session_id', { count: 'exact' })
      .limit(0)
      .in('game_session_id', ids)
      .in('session_phase', scopedPhases);
    if (group === 'scheduled') return query.not('schedule_date', 'is', null);
    if (isUnscheduledGroup) return query.is('schedule_date', null);
    return query;
  };

  type Rows = QueryData<ReturnType<typeof makeQuery>>;
  const rows: Rows = [];
  const includeRecruitingCount = group === 'unscheduled';
  let totalCount = 0;
  let recruitingCount = 0;
  const needed = offset + limit;
  for (const ids of chunkIds(sessionIds)) {
    const countQuery = makeCountQuery(ids);
    // 日程未確定は募集中とそれ以外の件数をページとは独立して数える。
    const [other, recruiting] = await Promise.all([
      includeRecruitingCount
        ? countQuery.neq('session_phase', SessionPhases.RECRUITING.value)
        : countQuery,
      includeRecruitingCount
        ? makeCountQuery(ids).eq(
            'session_phase',
            SessionPhases.RECRUITING.value,
          )
        : null,
    ]);
    const countError = other.error ?? recruiting?.error;
    if (countError) return err(new Error(countError.message));
    const recruitingInChunk = recruiting?.count ?? 0;
    recruitingCount += recruitingInChunk;
    totalCount += (other.count ?? 0) + recruitingInChunk;
    for (let start = 0; start < needed; start += SCOPE_PAGE_SIZE) {
      const end = Math.min(start + SCOPE_PAGE_SIZE, needed) - 1;
      const { data, error } = await makeQuery(ids).range(start, end);
      if (error) return err(new Error(error.message));
      rows.push(...data);
      if (data.length < end - start + 1) break;
    }
  }
  const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  rows.sort((a, b) => {
    if (history || (sort === 'date_asc' && !isUnscheduledGroup)) {
      if (a.schedule_date === null && b.schedule_date !== null) return 1;
      if (a.schedule_date !== null && b.schedule_date === null) return -1;
      if (a.schedule_date !== null && b.schedule_date !== null) {
        const compared = compareText(a.schedule_date, b.schedule_date);
        if (compared) return sort === 'date_desc' ? -compared : compared;
      }
    }
    const compared = compareText(a.created_at, b.created_at);
    if (compared)
      return sort === 'created_desc' || sort === 'date_desc'
        ? -compared
        : compared;
    return compareText(a.game_session_id, b.game_session_id);
  });
  const sessions = rows
    .slice(offset, offset + limit)
    .map(({ scenario, participants, ...session }) => ({
      ...camelCaseKeys(session),
      scenario: isNil(scenario) ? null : camelCaseKeys(scenario),
      confirmedCount: countConfirmedParticipants(
        participants.map(camelCaseKeys),
      ),
    }));
  return ok({
    sessions,
    totalCount,
    ...(includeRecruitingCount ? { recruitingCount } : {}),
  });
};

export const getUpcomingSessions = async (
  userId: string,
  sort: UpcomingSortOption = 'date_asc',
  limit = 20,
  offset = 0,
  group: UpcomingListGroup = 'all',
): Promise<Result<UpcomingSessionPage>> => {
  try {
    const supabase = await createDbClient();

    const scope = await getSessionScope(supabase, userId);
    if (!scope.success) return scope;
    const { participants: userSessions, managedRoles, sessionIds } = scope.data;
    if (sessionIds.length === 0)
      return ok({
        sessions: [],
        totalCount: 0,
        ...(group === 'unscheduled' ? { recruitingCount: 0 } : {}),
      });
    const membershipBySession = new Map(
      userSessions.map((participant) => [participant.session_id, participant]),
    );

    const pageResult = await getScopedSessionPage(
      supabase,
      sessionIds,
      upcomingSessionPhases,
      sort,
      group,
      false,
      limit,
      offset,
    );
    if (!pageResult.success) return pageResult;
    const { sessions: pageSessions, ...counts } = pageResult.data;
    const pageIds = pageSessions.map((session) => session.gameSessionId);
    const [blocksResult, actionData] = await Promise.all([
      getScheduleBlocks(supabase, pageIds),
      getSessionActionData(supabase, userId, {
        kind: 'page',
        sessionIds: pageIds,
      }),
    ]);
    if (!blocksResult.success) return blocksResult;
    if (!actionData.success) return actionData;
    const { pendingApplications, submittedSessionIds } = actionData.data;
    const pendingCountBySession = new Map(
      pendingApplications.map(({ gameSessionId, pendingCount }) => [
        gameSessionId,
        pendingCount,
      ]),
    );
    const sessions = pageSessions.map((session): UpcomingSession => {
      const { gameSessionId } = session;
      const membership = membershipBySession.get(gameSessionId);
      const management = managedRoles.get(gameSessionId);
      const card = {
        ...session,
        scheduleTimeBlocks: getConfirmedTimeBlocks(
          session.schedulePhase,
          blocksResult.data.get(gameSessionId) ?? [],
        ),
        myRole: management?.isKeeper
          ? ParticipantTypes.KEEPER.value
          : (membership?.participant_type ?? null),
        isHost: managedRoles.has(gameSessionId),
        isOrganizer: management?.isOrganizer ?? false,
        myParticipantStatus: membership?.participant_status ?? null,
        pendingApplicationCount: pendingCountBySession.get(gameSessionId) ?? 0,
        hasAvailabilitySubmission: submittedSessionIds.has(gameSessionId),
      };
      return {
        ...card,
        actionLabel: getSessionCardActionLabel(card),
      };
    });

    return ok({ sessions, ...counts });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

const historyRoleByFilter = {
  keeper: ParticipantTypes.KEEPER.value,
  player: ParticipantTypes.PLAYER.value,
  spectator: ParticipantTypes.SPECTATOR.value,
};

const historyPhaseByStatus = {
  completed: SessionPhases.COMPLETED.value,
  cancelled: SessionPhases.CANCELLED.value,
};

const historyPhases = Object.values(historyPhaseByStatus);
const HISTORY_YEAR_PADDING_DAYS = 1;

/** 履歴の対象と、一覧・集計で共通の役割を決める。 */
const getHistoryEntries = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  userId: string,
): Promise<Result<HistoryEntry[]>> => {
  const scope = await getSessionScope(supabase, userId);
  if (!scope.success) return scope;
  const { participants, managedRoles, sessionIds } = scope.data;
  const membershipBySession = new Map(
    participants.map((participant) => [participant.session_id, participant]),
  );
  const confirmedStatus = ParticipantStatuses.CONFIRMED.value;
  const candidateIds = sessionIds.filter(
    (id) =>
      managedRoles.has(id) ||
      membershipBySession.get(id)?.participant_status === confirmedStatus,
  );

  const entries: HistoryEntry[] = [];
  for (const ids of chunkIds(candidateIds)) {
    for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('game_sessions')
        .select(`
          game_session_id, session_phase, schedule_date, keeper_id,
          scenario:scenarios(scenario_system_id, system:scenario_systems(name))
        `)
        .in('game_session_id', ids)
        .in('session_phase', historyPhases)
        .order('game_session_id', { ascending: true })
        .range(offset, offset + SCOPE_PAGE_SIZE - 1);
      if (!isNil(error)) return err(new Error(error.message));

      const rows = data ?? [];
      for (const row of rows) {
        const id = row.game_session_id;
        const membership = membershipBySession.get(id);
        const management = managedRoles.get(id);
        const confirmedRole =
          membership?.participant_status === confirmedStatus
            ? membership.participant_type
            : null;
        entries.push({
          id,
          role:
            row.keeper_id === userId
              ? ParticipantTypes.KEEPER.value
              : (confirmedRole ?? 'host'),
          phase: row.session_phase,
          systemId: row.scenario?.scenario_system_id ?? null,
          systemName: row.scenario?.system?.name ?? null,
          scheduleDate: row.schedule_date,
          keeperId: row.keeper_id,
          isHost: managedRoles.has(id),
          isOrganizer: management?.isOrganizer ?? false,
          myParticipantStatus: membership?.participant_status ?? null,
        });
      }
      if (rows.length < SCOPE_PAGE_SIZE) break;
    }
  }
  return ok(entries);
};

const getHistoryParticipants = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  sessionIds: string[],
) => {
  const bySession = new Map<string, HistorySession['participants']>();
  for (const ids of chunkIds(sessionIds)) {
    // 応答上限に達した場合は、確定の参加者を取りこぼさないよう次のページを読む。
    for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('session_participants')
        .select(
          'session_id, user_id, participant_type, user:users(nickname, image)',
        )
        .in('session_id', ids)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
        .order('session_id', { ascending: true })
        .order('user_id', { ascending: true })
        .range(offset, offset + SCOPE_PAGE_SIZE - 1);
      if (!isNil(error)) return err(new Error(error.message));

      const rows = data ?? [];
      for (const { session_id, user_id, user } of rows) {
        const participants = bySession.get(session_id) ?? [];
        participants.push({
          userId: user_id,
          nickname: userNickname(user),
          image: user?.image ?? null,
        });
        bySession.set(session_id, participants);
      }
      if (rows.length < SCOPE_PAGE_SIZE) break;
    }
  }
  return ok(bySession);
};

const getConfirmedHistoryParticipantIds = async (
  supabase: Awaited<ReturnType<typeof createDbClient>>,
  sessionIds: string[],
) => {
  const bySession = new Map<
    string,
    HistoryOverviewSessionDetails['confirmedUserIds']
  >();
  for (const ids of chunkIds(sessionIds)) {
    for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('session_participants')
        .select('session_id, user_id')
        .in('session_id', ids)
        .eq('participant_status', ParticipantStatuses.CONFIRMED.value)
        .order('session_id', { ascending: true })
        .order('user_id', { ascending: true })
        .range(offset, offset + SCOPE_PAGE_SIZE - 1);
      if (!isNil(error)) return err(new Error(error.message));

      const rows = data ?? [];
      for (const { session_id, user_id } of rows) {
        const userIds = bySession.get(session_id) ?? [];
        userIds.push(user_id);
        bySession.set(session_id, userIds);
      }
      if (rows.length < SCOPE_PAGE_SIZE) break;
    }
  }
  return ok(bySession);
};

/** 履歴全体の件数と、今年の完了セッションのまとめを取得する。 */
export const getHistoryOverview = async (
  userId: string,
  today: string,
): Promise<Result<HistoryOverview>> => {
  try {
    const supabase = await createDbClient();
    const entries = await getHistoryEntries(supabase, userId);
    if (!entries.success) return entries;

    // 年の境目で保存された日付と日本時間の開催日がずれる分を含める。
    const year = Number(today.split('-')[0]);
    const from = new Date(Date.UTC(year, 0, 1 - HISTORY_YEAR_PADDING_DAYS))
      .toISOString()
      .slice(0, today.length);
    const before = new Date(
      Date.UTC(year + 1, 0, 1 + HISTORY_YEAR_PADDING_DAYS),
    )
      .toISOString()
      .slice(0, today.length);
    const ids = entries.data
      .filter(({ phase, role, scheduleDate }) => {
        if (
          phase !== SessionPhases.COMPLETED.value ||
          role === 'host' ||
          isNil(scheduleDate)
        )
          return false;
        const date = scheduleDate.slice(0, today.length);
        return date >= from && date < before;
      })
      .map(({ id }) => id);

    const [blocks, participants] = await Promise.all([
      getScheduleBlocks(supabase, ids),
      getConfirmedHistoryParticipantIds(supabase, ids),
    ]);
    if (!blocks.success) return blocks;
    if (!participants.success) return participants;

    const details = new Map<string, HistoryOverviewSessionDetails>(
      ids.map((id) => [
        id,
        {
          blocks: blocks.data.get(id) ?? [],
          confirmedUserIds: participants.data.get(id) ?? [],
        },
      ]),
    );
    return ok(aggregateHistoryOverview(entries.data, details, userId, today));
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 主催または参加が確定した、完了・中止のセッションを取得する。 */
export const getHistorySessions = async (
  userId: string,
  roles: RoleFilterValue[] = [],
  statuses: StatusFilterValue[] = [],
  systemIds: string[] = [],
  sort: HistorySortOption = 'date_desc',
  limit = 20,
  offset = 0,
): Promise<Result<SearchResult<HistorySession>>> => {
  try {
    const supabase = await createDbClient();
    const entries = await getHistoryEntries(supabase, userId);
    if (!entries.success) return entries;

    const selectedRoles = new Set<HistoryEntry['role']>(
      roles.map((role) => historyRoleByFilter[role]),
    );
    const targetPhases =
      statuses.length === 0
        ? historyPhases
        : statuses.map((status) => historyPhaseByStatus[status]);
    const selectedSystems = new Set(systemIds);
    const entriesById = new Map<string, HistoryEntry>();
    for (const entry of entries.data) {
      if (selectedRoles.size > 0 && !selectedRoles.has(entry.role)) continue;
      if (!targetPhases.some((phase) => phase === entry.phase)) continue;
      if (
        selectedSystems.size > 0 &&
        (isNil(entry.systemId) || !selectedSystems.has(entry.systemId))
      )
        continue;

      entriesById.set(entry.id, entry);
    }
    if (entriesById.size === 0) return ok({ sessions: [], totalCount: 0 });

    const pageResult = await getScopedSessionPage(
      supabase,
      [...entriesById.keys()],
      targetPhases,
      sort,
      'all',
      true,
      limit,
      offset,
    );
    if (!pageResult.success) return pageResult;
    const { sessions: pageSessions, totalCount } = pageResult.data;
    if (pageSessions.length === 0) return ok({ sessions: [], totalCount });

    const gameSessionIds = pageSessions.map((s) => s.gameSessionId);
    const [participantsResult, blocksResult] = await Promise.all([
      getHistoryParticipants(supabase, gameSessionIds),
      getScheduleBlocks(supabase, gameSessionIds),
    ]);
    if (!participantsResult.success) return participantsResult;
    if (!blocksResult.success) return blocksResult;

    const sessions = pageSessions.map((session): HistorySession => {
      const { gameSessionId } = session;
      const entry = entriesById.get(gameSessionId);
      const scheduleTimeBlocks = blocksResult.data.get(gameSessionId) ?? [];
      return {
        ...session,
        scheduleTimeBlocks,
        myRole: entry?.role === 'host' ? null : (entry?.role ?? null),
        isHost: entry?.isHost ?? false,
        isOrganizer: entry?.isOrganizer ?? false,
        myParticipantStatus: entry?.myParticipantStatus ?? null,
        participants: participantsResult.data.get(gameSessionId) ?? [],
        durationMinutes:
          session.sessionPhase === SessionPhases.COMPLETED.value &&
          scheduleTimeBlocks.length > 0
            ? calcTotalTimeBlockMinutes(scheduleTimeBlocks)
            : null,
      };
    });

    return ok({ sessions, totalCount });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * カレンダー用セッションデータを取得
 */
export const getCalendarSessions = async (
  userId: string,
  year: number,
  month: number,
): Promise<Result<CalendarData>> => {
  try {
    if (!isCalendarMonthInRange(year, month)) {
      return err(new Error('表示月が不正です'));
    }
    const supabase = await createDbClient();
    const scope = await getSessionScope(supabase, userId);
    if (!scope.success) return scope;
    const { participants, managedRoles, sessionIds } = scope.data;
    if (sessionIds.length === 0) return ok({ sessions: [] });

    const { instantStart, instantEnd } = getCalendarRange(year, month);
    const candidateIds = new Set<string>();

    for (const chunk of chunkIds(sessionIds)) {
      for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('game_schedule_time_blocks')
          .select('game_schedule_time_block_id, session_id')
          .in('session_id', chunk)
          .lt('start_at', instantEnd)
          .gt('end_at', instantStart)
          .order('game_schedule_time_block_id', { ascending: true })
          .range(offset, offset + SCOPE_PAGE_SIZE - 1);
        if (error) return err(new Error(error.message));
        for (const block of data) candidateIds.add(block.session_id);
        if (data.length < SCOPE_PAGE_SIZE) break;
      }
      for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('game_sessions')
          .select('game_session_id')
          .in('game_session_id', chunk)
          .gte('schedule_date', instantStart)
          .lt('schedule_date', instantEnd)
          .order('game_session_id', { ascending: true })
          .range(offset, offset + SCOPE_PAGE_SIZE - 1);
        if (error) return err(new Error(error.message));
        for (const session of data) candidateIds.add(session.game_session_id);
        if (data.length < SCOPE_PAGE_SIZE) break;
      }
    }
    if (candidateIds.size === 0) return ok({ sessions: [] });

    const rows = [];
    const candidates = [...candidateIds];
    for (const chunk of chunkIds(candidates)) {
      for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('game_sessions')
          .select(
            'game_session_id, session_name, session_phase, schedule_phase, schedule_date, scenario:scenarios(name, system:scenario_systems(name))',
          )
          .in('game_session_id', chunk)
          .in('session_phase', upcomingSessionPhases)
          .order('game_session_id', { ascending: true })
          .range(offset, offset + SCOPE_PAGE_SIZE - 1);
        if (error) return err(new Error(error.message));
        rows.push(...data);
        if (data.length < SCOPE_PAGE_SIZE) break;
      }
    }
    const blockResult = await getScheduleBlocks(
      supabase,
      rows.map((row) => row.game_session_id),
    );
    if (!blockResult.success) return blockResult;
    const roleMap = new Map(
      participants.map((p) => [p.session_id, p.participant_type]),
    );
    const rangeStart = parseTimestamp(instantStart);
    const rangeEnd = parseTimestamp(instantEnd);
    const sessions: CalendarData['sessions'] = rows.flatMap((row) => {
      const gameSessionId = row.game_session_id;
      const management = managedRoles.get(gameSessionId);
      const blocks = blockResult.data.get(gameSessionId) ?? [];
      const scheduleTimeBlocks = blocks.filter(
        ({ startAt, endAt }) =>
          parseTimestamp(startAt) < rangeEnd &&
          parseTimestamp(endAt) > rangeStart,
      );
      // 確定枠がすべて範囲外なら、日程の要約で補わない。
      if (blocks.length > 0 && scheduleTimeBlocks.length === 0) return [];
      return [
        {
          gameSessionId,
          sessionName: row.session_name,
          sessionPhase: row.session_phase,
          schedulePhase: row.schedule_phase,
          scheduleDate: row.schedule_date,
          scenario: row.scenario,
          scheduleTimeBlocks,
          myRole: management?.isKeeper
            ? ParticipantTypes.KEEPER.value
            : (roleMap.get(gameSessionId) ?? null),
          isOrganizer: management?.isOrganizer ?? false,
          isHost: managedRoles.has(gameSessionId),
        },
      ];
    });
    return ok({ sessions });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 調整中のセッションに閲覧者が出したスケジュールをカレンダーの範囲で取得する。 */
export const getCalendarAvailability = async (
  userId: string,
  year: number,
  month: number,
): Promise<Result<CalendarAvailabilityData>> => {
  try {
    if (!isCalendarMonthInRange(year, month)) {
      return err(new Error('表示月が不正です'));
    }
    const supabase = await createDbClient();
    const scope = await getSessionScope(supabase, userId);
    if (!scope.success) throw scope.error;
    const { sessionIds } = scope.data;
    if (sessionIds.length === 0) return ok({ blocks: [] });

    const { instantStart, instantEnd } = getCalendarRange(year, month);
    const rows = [];
    for (const chunk of chunkIds(sessionIds)) {
      for (let offset = 0; ; offset += SCOPE_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('session_availability_time_blocks')
          .select(
            'availability_time_block_id, session_id, start_at, end_at, session:game_sessions!inner(session_name, schedule_phase, session_phase)',
          )
          .in('session_id', chunk)
          .eq('user_id', userId)
          .lt('start_at', instantEnd)
          .gt('end_at', instantStart)
          .eq('session.schedule_phase', SchedulePhases.ADJUSTING.value)
          .in('session.session_phase', upcomingSessionPhases)
          .order('start_at', { ascending: true })
          .order('availability_time_block_id', { ascending: true })
          .range(offset, offset + SCOPE_PAGE_SIZE - 1);
        if (isNil(data)) {
          throw new Error(
            error?.message ?? 'スケジュールを取得できませんでした',
          );
        }
        rows.push(...data);
        if (data.length < SCOPE_PAGE_SIZE) break;
      }
    }

    rows.sort(
      (a, b) =>
        parseTimestamp(a.start_at).getTime() -
          parseTimestamp(b.start_at).getTime() ||
        a.availability_time_block_id.localeCompare(
          b.availability_time_block_id,
        ),
    );
    return ok({
      blocks: rows.map((row) => ({
        gameSessionId: row.session_id,
        sessionName: row.session.session_name,
        startAt: row.start_at,
        endAt: row.end_at,
      })),
    });
  } catch (e) {
    const error = e instanceof Error ? e : new Error('Unknown error');
    logger.error`カレンダー用のスケジュール取得に失敗: ${error}`;
    return err(error);
  }
};

/**
 * 全システムを取得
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
