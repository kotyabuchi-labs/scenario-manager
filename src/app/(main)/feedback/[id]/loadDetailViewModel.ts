import { notFound } from 'next/navigation';
import { isNil } from 'ramda';

import { getFeedbackById, getFeedbackModerationInfo } from '../adapter';
import { getFeedbackViewer } from '../getFeedbackViewer';
import {
  loadFeedbackSearchParams,
  serializeFeedbackSearchParams,
} from '../searchParams';

import { isValidUlid } from '@/lib/validateUlid';
import { ok } from '@/types/result';

import type { SearchParams } from 'nuqs/server';

/**
 * 詳細の表示データに閲覧者の権限と一覧の検索条件を組み合わせる。
 * 本体・閲覧者・運営だけが読む項目のどれかを取得できなければ投げ、同じ階層の error.tsx が受ける。
 */
export const getFeedbackDetailViewModel = async (
  id: string,
  searchParams: Promise<SearchParams>,
) => {
  if (!isValidUlid(id)) notFound();

  const viewer = await getFeedbackViewer();
  if (!viewer.success) {
    if (viewer.error.reason === 'unauthenticated') return null;
    if (viewer.error.reason === 'unavailable') {
      throw new Error(viewer.error.message);
    }
  }
  // 初回の登録を終えていない人は null
  const user = viewer.success ? viewer.data : null;
  const isModerator = user?.isModerator === true;
  const [result, moderationInfo, filters] = await Promise.all([
    getFeedbackById(id, user?.userId),
    isModerator ? getFeedbackModerationInfo(id) : ok(null),
    loadFeedbackSearchParams(searchParams),
  ]);
  if (!result.success) throw result.error;
  if (isNil(result.data)) notFound();
  // 空のまま見せると、保存したときに今の運営メモを消してしまう
  if (!moderationInfo.success) throw moderationInfo.error;

  // 画像の API は未登録の人を断る。渡すと、登録を終えたあとも読み込みの失敗が画面に残る
  const feedback = {
    ...result.data,
    ...(isNil(user) ? { screenshotUrl: null } : {}),
    ...(moderationInfo.data ?? {
      adminNote: null,
      pageUrl: null,
      browserInfo: null,
    }),
  };

  return {
    feedback: isModerator
      ? feedback
      : {
          ...feedback,
          priority: null,
          appVersion: null,
          element: null,
        },
    isAuthor: user?.userId === feedback.userId,
    isLoggedIn: !isNil(user),
    isModerator,
    listQuery: serializeFeedbackSearchParams(filters),
  };
};
