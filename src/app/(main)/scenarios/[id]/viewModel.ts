import { isNil } from 'ramda';

import {
  getScenarioDetail,
  getScenarioPlayedCount,
  getScenarioReviews,
  getScenarioSessions,
  getScenarioVideoLinks,
  getUserScenarioPreference,
} from './adapter';
import { pickNextSession, sortRelatedSessions } from './relatedSessions';

import { getCurrentUser } from '@/db/currentUser';
import { createClient } from '@/lib/supabase/server';

import type {
  ReviewWithUser,
  ScenarioDetail,
  SessionWithKeeper,
  VideoLinkWithSession,
} from './interface';

export type ScenarioDetailViewModel = {
  scenario: ScenarioDetail;
  reviews: ReviewWithUser[];
  reviewTotalCount: number;
  sessions: SessionWithKeeper[];
  nextSession: SessionWithKeeper | null;
  videos: VideoLinkWithSession[];
  playedCount: number;
  currentUserId?: string;
  isFavorite: boolean;
  isPlayed: boolean;
  isLoggedIn: boolean;
  now: string;
};

/** 単独ページとインターセプト詳細で同じ表示データを組み立てる。 */
export const getScenarioDetailViewModel = async (
  id: string,
): Promise<ScenarioDetailViewModel | null> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  let currentUserId: string | undefined;
  if (authUser) {
    const userResult = await getCurrentUser();
    if (userResult.success && userResult.data) {
      currentUserId = userResult.data.userId;
    }
  }

  // Cloudflare Workers 環境での安定性を保つため、DB への読み取りは順次実行する。
  const scenarioResult = await getScenarioDetail(id);
  if (!scenarioResult.success || isNil(scenarioResult.data)) return null;

  const reviewsResult = await getScenarioReviews(id, 'newest', 10, 0);
  const sessionsResult = await getScenarioSessions(id, currentUserId ?? null);
  const videosResult = await getScenarioVideoLinks(id, 20);
  const playedCountResult = await getScenarioPlayedCount(id);

  let isFavorite = false;
  let isPlayed = false;
  if (!isNil(currentUserId)) {
    const prefResult = await getUserScenarioPreference(id, currentUserId);
    if (prefResult.success && prefResult.data) {
      isFavorite = prefResult.data.isLike;
      isPlayed = prefResult.data.isPlayed;
    }
  }

  const sessions = sessionsResult.success ? sessionsResult.data : [];
  // 並び順・次回の開催・行の表示で同じ時刻を使う。
  const now = new Date();

  return {
    scenario: scenarioResult.data,
    reviews: reviewsResult.success ? reviewsResult.data.reviews : [],
    reviewTotalCount: reviewsResult.success ? reviewsResult.data.totalCount : 0,
    sessions: sortRelatedSessions(sessions, now),
    nextSession: pickNextSession(sessions, now),
    now: now.toISOString(),
    videos: videosResult.success ? videosResult.data : [],
    playedCount: playedCountResult.success ? playedCountResult.data : 0,
    ...(currentUserId ? { currentUserId } : {}),
    isFavorite,
    isPlayed,
    isLoggedIn: !isNil(currentUserId),
  };
};
