import { isNil } from 'ramda';

import {
  getOwnReview,
  getRegistrableSessions,
  getScenarioDetail,
  getScenarioPlayedCount,
  getScenarioReviews,
  getScenarioSessions,
  getScenarioVideoLinks,
  getUserScenarioPreference,
} from './adapter';
import { canEditScenario } from './canEditScenario';
import { pickNextSession, sortRelatedSessions } from './relatedSessions';

import { getAppLogger } from '@/lib/logger';
import { getPageViewer } from '@/lib/pageViewerId';

import type { Result } from '@/types/result';
import type {
  RegistrableSession,
  ReviewPage,
  ScenarioDetail,
  SessionWithKeeper,
  VideoLinkWithSession,
} from './interface';

const logger = getAppLogger(['app', 'scenarios']);

/** 節ごとの読み込みに失敗した値は、0件や未選択と区別するため null にする。 */
export type ScenarioDetailViewModel = {
  scenario: ScenarioDetail;
  /** 新着順の1ページ目 */
  reviewPage: ReviewPage | null;
  sessions: SessionWithKeeper[] | null;
  nextSession: SessionWithKeeper | null;
  videos: VideoLinkWithSession[] | null;
  /** 動画を登録できるセッション。無いか、読み込めなかったときは空で、登録の入口を出さない */
  registrableSessions: RegistrableSession[];
  playedCount: number | null;
  currentUserId?: string;
  isFavorite: boolean | null;
  isPlayed: boolean | null;
  /** このシナリオのレビューを投稿済みか */
  hasOwnReview: boolean | null;
  isLoggedIn: boolean;
  canEdit: boolean;
  now: string;
};

/** 失敗を記録し、画面に「読み込めなかった」と伝える null に変える。 */
const valueOrNull = <T>(result: Result<T>, target: string): T | null => {
  if (result.success) return result.data;
  logger.error`シナリオ詳細の${target}を取得できませんでした: ${result.error}`;
  return null;
};

/**
 * 単独ページとインターセプト詳細で同じ表示データを組み立てる。
 * シナリオが無ければ null を返し、シナリオを読み込めなければ投げて error.tsx に再試行の画面を出させる。
 */
export const getScenarioDetailViewModel = async (
  id: string,
): Promise<ScenarioDetailViewModel | null> => {
  const viewer = await getPageViewer();
  const currentUserId = viewer?.userId ?? null;

  // Cloudflare Workers 環境での安定性を保つため、DB への読み取りは順次実行する。
  const scenarioResult = await getScenarioDetail(id);
  if (!scenarioResult.success) {
    logger.error`シナリオを取得できませんでした: ${scenarioResult.error}`;
    throw new Error('シナリオを読み込めませんでした');
  }
  if (isNil(scenarioResult.data)) return null;

  const reviewsResult = await getScenarioReviews(id);
  const sessionsResult = await getScenarioSessions(id, currentUserId);
  const videosResult = await getScenarioVideoLinks(id, 20);
  const playedCountResult = await getScenarioPlayedCount(id);

  let isFavorite: boolean | null = false;
  let isPlayed: boolean | null = false;
  let hasOwnReview: boolean | null = false;
  let registrableSessions: RegistrableSession[] = [];
  if (!isNil(currentUserId)) {
    const preferenceResult = await getUserScenarioPreference(id, currentUserId);
    if (preferenceResult.success) {
      isFavorite = preferenceResult.data?.isLike ?? false;
      isPlayed = preferenceResult.data?.isPlayed ?? false;
    } else {
      logger.error`シナリオ詳細の自分の記録を取得できませんでした: ${preferenceResult.error}`;
      isFavorite = null;
      isPlayed = null;
    }
    const ownReviewResult = await getOwnReview(id, currentUserId);
    if (ownReviewResult.success) {
      hasOwnReview = !isNil(ownReviewResult.data);
    } else {
      logger.error`シナリオ詳細の自分のレビューを取得できませんでした: ${ownReviewResult.error}`;
      hasOwnReview = null;
    }
    registrableSessions =
      valueOrNull(
        await getRegistrableSessions(id, currentUserId),
        '動画を登録できるセッション',
      ) ?? [];
  }

  const sessions = valueOrNull(sessionsResult, '関連セッション');
  // 並び順・次回の開催・行の表示で同じ時刻を使う。
  const now = new Date();

  return {
    scenario: scenarioResult.data,
    reviewPage: valueOrNull(reviewsResult, 'レビュー'),
    sessions: isNil(sessions) ? null : sortRelatedSessions(sessions, now),
    nextSession: isNil(sessions) ? null : pickNextSession(sessions, now),
    now: now.toISOString(),
    videos: valueOrNull(videosResult, 'プレイ動画'),
    registrableSessions,
    playedCount: valueOrNull(playedCountResult, 'プレイ済みの人数'),
    ...(isNil(currentUserId) ? {} : { currentUserId }),
    isFavorite,
    isPlayed,
    hasOwnReview,
    isLoggedIn: !isNil(currentUserId),
    canEdit: canEditScenario(viewer, scenarioResult.data.createdById),
  };
};
