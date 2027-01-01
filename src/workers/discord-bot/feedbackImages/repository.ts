import { isNil } from 'ramda';

import { createBotDbClient } from '../db';

import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

type CountedResult<T> = {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
};

/**
 * 該当する投稿を、DB が数えた件数と行の数が合うときだけ成功にする。
 * 本文が空の応答や 404 の空の配列は、エラーにならず「該当なし」に見える。
 * そのまま使うと、投稿に付いている画像を使われていないと判定してしまう
 */
const toCountedPosts = async <T>(
  query: PromiseLike<CountedResult<T>>,
): Promise<Result<T[]>> => {
  try {
    const { data, count, error } = await query;
    if (!isNil(error)) return err(new Error(error.message));
    if (isNil(data) || data.length !== count)
      return err(new Error('投稿の件数を確かめられませんでした'));
    return ok(data);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('DB 呼び出しで例外'));
  }
};

/** 渡したキーのスクリーンショットが付いている投稿 */
export const fetchPostsByScreenshot = (env: DiscordBotEnv, keys: string[]) =>
  toCountedPosts(
    createBotDbClient(env)
      .from('feedbacks')
      .select('screenshot_url', { count: 'exact' })
      .in('screenshot_url', keys),
  );

/** 渡した ID のうち、残っている投稿 */
export const fetchPostsById = (env: DiscordBotEnv, feedbackIds: string[]) =>
  toCountedPosts(
    createBotDbClient(env)
      .from('feedbacks')
      .select('feedback_id', { count: 'exact' })
      .in('feedback_id', feedbackIds),
  );
