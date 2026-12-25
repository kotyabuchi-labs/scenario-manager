import { notFound } from 'next/navigation';
import { isNil } from 'ramda';

import { getFeedbackById } from '../adapter';
import { getFeedbackAuth } from '../getFeedbackAuth';
import {
  loadFeedbackSearchParams,
  serializeFeedbackSearchParams,
} from '../searchParams';

import { Roles } from '@/db/enum';
import { selectCurrentUser } from '@/db/helpers';
import { isValidUlid } from '@/lib/validateUlid';

import type { SearchParams } from 'nuqs/server';

/**
 * 詳細の表示データに閲覧者の権限と一覧の検索条件を組み合わせる。
 * 本体か閲覧者を取得できなければ投げ、同じ階層の error.tsx が受ける。
 */
export const getFeedbackDetailViewModel = async (
  id: string,
  searchParams: Promise<SearchParams>,
) => {
  if (!isValidUlid(id)) notFound();

  const { supabase, user: authUser } = await getFeedbackAuth();
  if (isNil(authUser)) return null;

  const { data: user, error: userError } = await selectCurrentUser(supabase)
    .select('user_id, role')
    .maybeSingle();
  if (!isNil(userError)) throw userError;

  const [result, filters] = await Promise.all([
    getFeedbackById(id, user?.user_id),
    loadFeedbackSearchParams(searchParams),
  ]);
  if (!result.success) throw result.error;
  if (isNil(result.data)) notFound();

  // 画像の API は未登録の人を断る。渡すと、登録を終えたあとも読み込みの失敗が画面に残る
  const feedback = isNil(user)
    ? { ...result.data, screenshotUrl: null }
    : result.data;
  const isModerator = user?.role === Roles.MODERATOR.value;

  return {
    feedback: isModerator
      ? feedback
      : {
          ...feedback,
          adminNote: null,
          priority: null,
          pageUrl: null,
          browserInfo: null,
          appVersion: null,
          element: null,
        },
    isAuthor: user?.user_id === feedback.userId,
    isLoggedIn: !isNil(user),
    isModerator,
    listQuery: serializeFeedbackSearchParams(filters),
  };
};
