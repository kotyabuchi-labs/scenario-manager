import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { User } from '../interface';

const logger = getAppLogger(['app', 'users']);

const PEOPLE_PAGE_SIZE = 1000;
const UNIQUE_VIOLATION = '23505';

type FollowPerson = Pick<User, 'userId' | 'userName' | 'nickname' | 'image'>;

/** 見ている人のフォロー中とフォロワー。どちらも新しい順 */
type FollowPeople = { following: FollowPerson[]; followers: FollowPerson[] };

type FollowPair = { followerId: string; followeeId: string };

const PEOPLE = {
  following: {
    ownColumn: 'follower_id',
    otherColumn: 'followee_id',
    select:
      'person:users!user_follows_followee_id_fkey(user_id, user_name, nickname, image)',
  },
  followers: {
    ownColumn: 'followee_id',
    otherColumn: 'follower_id',
    select:
      'person:users!user_follows_follower_id_fkey(user_id, user_name, nickname, image)',
  },
} as const;

const readPeople = async (
  userId: string,
  kind: keyof typeof PEOPLE,
): Promise<FollowPerson[]> => {
  const supabase = await createDbClient();
  const { ownColumn, otherColumn, select } = PEOPLE[kind];
  const people: FollowPerson[] = [];
  for (let offset = 0; ; offset += PEOPLE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('user_follows')
      .select(select)
      .eq(ownColumn, userId)
      .order('created_at', { ascending: false })
      .order(otherColumn, { ascending: true })
      .range(offset, offset + PEOPLE_PAGE_SIZE - 1);
    if (!isNil(error)) throw error;
    if (isNil(data)) return people;
    people.push(...data.map(({ person }) => camelCaseKeys(person)));
    if (data.length < PEOPLE_PAGE_SIZE) return people;
  }
};

/** 本人のフォロー中を、新しい順に読む。 */
export const getFollowing = async (
  userId: string,
): Promise<Result<FollowPerson[]>> => {
  try {
    return ok(await readPeople(userId, 'following'));
  } catch (error) {
    logger.error`フォロー中の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('フォロー中を取得できませんでした'));
  }
};

/** 本人のフォロー中とフォロワーを読む。DB は、本人がかかわるフォローしか返さない。 */
export const getFollowPeople = async (
  userId: string,
): Promise<Result<FollowPeople>> => {
  try {
    const [following, followers] = await Promise.all([
      readPeople(userId, 'following'),
      readPeople(userId, 'followers'),
    ]);
    return ok({ following, followers });
  } catch (error) {
    logger.error`フォロー中とフォロワーの取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('フォロー中とフォロワーを取得できませんでした'));
  }
};

/** followerId の利用者が、followeeId の利用者をフォローしているか。 */
export const getIsFollowing = async ({
  followerId,
  followeeId,
}: FollowPair): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('user_follows')
      .select('followee_id')
      .eq('follower_id', followerId)
      .eq('followee_id', followeeId)
      .maybeSingle();
    if (!isNil(error)) throw error;
    return ok(!isNil(data));
  } catch (error) {
    logger.error`フォローの取得に失敗しました（followeeId: ${followeeId}）: ${error}`;
    return err(new Error('フォローを取得できませんでした'));
  }
};

/** フォローする。もうフォローしていれば、そのままで成功にする。 */
export const createFollow = async ({
  followerId,
  followeeId,
}: FollowPair): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase
      .from('user_follows')
      .insert({ follower_id: followerId, followee_id: followeeId });
    if (!isNil(error) && error.code !== UNIQUE_VIOLATION) throw error;
    return ok(undefined);
  } catch (error) {
    logger.error`フォローできませんでした（followeeId: ${followeeId}）: ${error}`;
    return err(new Error('フォローできませんでした'));
  }
};

/** フォローを消す。フォローしていなければ、そのままで成功にする。 */
export const deleteFollow = async ({
  followerId,
  followeeId,
}: FollowPair): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase
      .from('user_follows')
      .delete()
      .eq('follower_id', followerId)
      .eq('followee_id', followeeId);
    if (!isNil(error)) throw error;
    return ok(undefined);
  } catch (error) {
    logger.error`フォローを消せませんでした（followerId: ${followerId}、followeeId: ${followeeId}）: ${error}`;
    return err(new Error('フォローを消せませんでした'));
  }
};

export type { FollowPeople, FollowPerson };
