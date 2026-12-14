import { isNil } from 'ramda';

import {
  getHostedRecruitments,
  getUserById,
  getUserPlayRecords,
  getUserReviews,
} from './adapter';
import { getPlayStats, groupPlayRecordsByMonth } from './playStats';

import { getCurrentUserId } from '@/app/(main)/sessions/adapter';
import { formatMonthDayJst, formatYearMonthJst } from '@/lib/formatters';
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
  playHistory: ReturnType<typeof groupPlayRecordsByMonth>;
  hostedRecruitments: PublicSession[];
  reviews: UserReview[];
  reviewCount: number;
};

/** ユーザー詳細の表示データを組み立てる。見つからない場合は成功の null を返す。 */
export const getUserViewModel = async (
  userId: string,
): Promise<Result<UserViewModel | null>> => {
  const [user, records, recruitments, reviews, viewerId] = await Promise.all([
    getUserById(userId),
    getUserPlayRecords(userId),
    getHostedRecruitments(userId),
    getUserReviews(userId),
    getCurrentUserId(),
  ]);

  if (!user.success) return user;
  if (isNil(user.data)) return ok(null);
  if (!records.success) return records;
  if (!recruitments.success) return recruitments;
  if (!reviews.success) return reviews;

  const { userName, nickname, bio, image, createdAt, lastloginAt } = user.data;

  return ok({
    user: { userId, userName, nickname, bio, image },
    isOwnProfile: viewerId === userId,
    memberSince: formatYearMonthJst(withUtcOffsetFallback(createdAt)),
    lastLoginDate: isNil(lastloginAt)
      ? null
      : formatMonthDayJst(withUtcOffsetFallback(lastloginAt)),
    playStats: getPlayStats(records.data),
    playHistory: groupPlayRecordsByMonth(records.data),
    hostedRecruitments: recruitments.data,
    reviews: reviews.data,
    reviewCount: reviews.data.length,
  });
};

export type { UserViewModel };
