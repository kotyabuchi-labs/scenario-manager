import { isNil } from 'ramda';

import {
  getCompletedPlays,
  getHostedRecruitments,
  getUserById,
  getUserPlayRecords,
  getUserReviews,
} from './adapter';
import { getPlayStats, groupPlayRecordsByMonth } from './playStats';

import { formatCompactDateJst, formatYearMonthJst } from '@/lib/formatters';
import { getPageViewerId } from '@/lib/pageViewerId';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';
import { ok, type Result } from '@/types/result';

import type { PublicSession } from '@/app/(main)/sessions/interface';
import type { User, UserReview } from './interface';

type UserViewModel = {
  user: Pick<User, 'userId' | 'userName' | 'nickname' | 'bio' | 'image'>;
  isOwnProfile: boolean;
  memberSince: string;
  lastLoginDate: string | null;
  playStats: ReturnType<typeof getPlayStats>;
  playHistory: {
    months: ReturnType<typeof groupPlayRecordsByMonth>;
    /** 上限を超えたので、新しい分だけを months に入れているか */
    isLimited: boolean;
  };
  hostedRecruitments: PublicSession[];
  reviews: UserReview[];
  reviewCount: number;
};

/** ユーザー詳細の表示データを組み立てる。見つからない場合は成功の null を返す。 */
export const getUserViewModel = async (
  userId: string,
): Promise<Result<UserViewModel | null>> => {
  const [user, history, plays, recruitments, reviews, viewerId] =
    await Promise.all([
      getUserById(userId),
      getUserPlayRecords(userId),
      getCompletedPlays(userId),
      getHostedRecruitments(userId),
      getUserReviews(userId),
      getPageViewerId(),
    ]);

  if (!user.success) return user;
  if (isNil(user.data)) return ok(null);
  if (!history.success) return history;
  if (!plays.success) return plays;
  if (!recruitments.success) return recruitments;
  if (!reviews.success) return reviews;

  const { userName, nickname, bio, image, createdAt, lastloginAt } = user.data;

  return ok({
    user: { userId, userName, nickname, bio, image },
    isOwnProfile: viewerId === userId,
    memberSince: formatYearMonthJst(withUtcOffsetFallback(createdAt)),
    lastLoginDate: isNil(lastloginAt)
      ? null
      : formatCompactDateJst(withUtcOffsetFallback(lastloginAt)),
    playStats: getPlayStats(plays.data),
    playHistory: {
      months: groupPlayRecordsByMonth(history.data.records),
      isLimited: history.data.isLimited,
    },
    hostedRecruitments: recruitments.data,
    reviews: reviews.data,
    reviewCount: reviews.data.length,
  });
};

export type { UserViewModel };
