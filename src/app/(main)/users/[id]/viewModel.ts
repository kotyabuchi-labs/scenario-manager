import { isNil } from 'ramda';

import {
  getCompletedPlays,
  getHostedRecruitments,
  getUserById,
  getUserPlayRecords,
  getUserReviews,
} from './adapter';
import { getFollowPeople, getIsFollowing } from './follow/adapter';
import { getPlayStats, groupPlayRecordsByMonth } from './playStats';

import { formatCompactDateJst, formatYearMonthJst } from '@/lib/formatters';
import { getPageViewerId } from '@/lib/pageViewerId';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';
import { ok, type Result } from '@/types/result';

import type { PublicSession } from '@/app/(main)/sessions/interface';
import type { FollowPeople } from './follow/adapter';
import type { User, UserReview } from './interface';

/** 自分のページにはフォロー中とフォロワーを、ほかの人のページには自分がフォローしているかを出す。 */
type UserFollow =
  | {
      type: 'own';
      /** 読み込めなかったら null。ページのほかの部分は表示する */
      people: FollowPeople | null;
    }
  | { type: 'other'; isLoggedIn: boolean; isFollowing: boolean };

type UserViewModel = {
  user: Pick<User, 'userId' | 'userName' | 'nickname' | 'bio' | 'image'>;
  isOwnProfile: boolean;
  follow: UserFollow;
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

const getUserFollow = async (
  userId: string,
  viewerId: string | null,
): Promise<Result<UserFollow>> => {
  if (isNil(viewerId)) {
    return ok({ type: 'other', isLoggedIn: false, isFollowing: false });
  }
  if (viewerId === userId) {
    const people = await getFollowPeople(userId);
    return ok({ type: 'own', people: people.success ? people.data : null });
  }
  const isFollowing = await getIsFollowing({
    followerId: viewerId,
    followeeId: userId,
  });
  return isFollowing.success
    ? ok({ type: 'other', isLoggedIn: true, isFollowing: isFollowing.data })
    : isFollowing;
};

/** ユーザー詳細の表示データを組み立てる。見つからない場合は成功の null を返す。 */
export const getUserViewModel = async (
  userId: string,
): Promise<Result<UserViewModel | null>> => {
  const [user, history, plays, recruitments, reviews, viewer] =
    await Promise.all([
      getUserById(userId),
      getUserPlayRecords(userId),
      getCompletedPlays(userId),
      getHostedRecruitments(userId),
      getUserReviews(userId),
      getPageViewerId().then(async (viewerId) => ({
        viewerId,
        follow: await getUserFollow(userId, viewerId),
      })),
    ]);

  if (!user.success) return user;
  if (isNil(user.data)) return ok(null);
  if (!history.success) return history;
  if (!plays.success) return plays;
  if (!recruitments.success) return recruitments;
  if (!reviews.success) return reviews;
  if (!viewer.follow.success) return viewer.follow;

  const { userName, nickname, bio, image, createdAt, lastloginAt } = user.data;

  return ok({
    user: { userId, userName, nickname, bio, image },
    isOwnProfile: viewer.viewerId === userId,
    follow: viewer.follow.data,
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

export type { UserFollow, UserViewModel };
