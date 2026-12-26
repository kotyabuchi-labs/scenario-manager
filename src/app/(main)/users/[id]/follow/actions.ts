'use server';

import { revalidatePath } from 'next/cache';

import { createFollow, deleteFollow } from './adapter';
import {
  FOLLOW_FAILED_SUMMARY,
  REMOVE_FOLLOWER_FAILED_SUMMARY,
} from './messages';

import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const revalidateUserPages = (...userIds: string[]) => {
  for (const userId of userIds) revalidatePath(`/users/${userId}`);
};

/** ログイン中の利用者が、userId の利用者をフォローする・やめる。 */
export const setFollowAction = async (
  userId: string,
  isFollowing: boolean,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);

  const pair = { followerId: viewer.data, followeeId: userId };
  const result = await (isFollowing ? createFollow(pair) : deleteFollow(pair));
  if (!result.success) return err({ message: FOLLOW_FAILED_SUMMARY });

  revalidateUserPages(viewer.data, userId);
  return ok(undefined);
};

/** ログイン中の利用者のフォロワーから、followerId の利用者を外す。 */
export const removeFollowerAction = async (
  followerId: string,
): Promise<Result<void, SaveFailure>> => {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return err(viewer.error);

  const result = await deleteFollow({ followerId, followeeId: viewer.data });
  if (!result.success) return err({ message: REMOVE_FOLLOWER_FAILED_SUMMARY });

  revalidateUserPages(viewer.data, followerId);
  return ok(undefined);
};
