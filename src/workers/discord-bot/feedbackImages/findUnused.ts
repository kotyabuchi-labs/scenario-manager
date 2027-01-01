import { isEmpty, isNil } from 'ramda';

import { DAY_MS } from '../notifications/constants';
import { fetchPostsById, fetchPostsByScreenshot } from './repository';

import { env as workerEnv } from 'cloudflare:workers';
import {
  elementImageKey,
  FEEDBACK_ELEMENT_IMAGE_PREFIX,
} from '@/lib/storage/feedbackImageRules';
import {
  FEEDBACK_SCREENSHOT_PREFIX,
  isScreenshotKey,
} from '@/lib/storage/feedbackScreenshotRules';
import { isValidUlid } from '@/lib/validateUlid';
import { err, ok, type Result } from '@/types/result';

import type { DiscordBotBuckets, DiscordBotEnv } from '../env';

/** 置いてからこの時間がたつまでは、送信の途中かもしれないので使われていないとみなさない */
const MIN_AGE_MS = DAY_MS;
/**
 * 1回の一覧で読む画像の数。同じ数のキーを1つの問い合わせの URL に並べるので、
 * URL の長さの上限（8KB 前後）に収まる数にする
 */
const IMAGES_PER_PAGE = 50;
/** 1回の処理で読むページの数。1ページごとに DB を1回読むので、外部への呼び出しの上限（50回）に収める */
const MAX_PAGES = 45;

type UnusedImages = {
  /** 一覧にあった画像の数 */
  checked: number;
  /** どの投稿にも付いていない画像のキー */
  unusedKeys: string[];
  /** 上限に達して、見ていない画像が残っているか */
  isTruncated: boolean;
};

/** 画像の種類ごとの、キーの始まり */
const IMAGE_PREFIXES = [
  FEEDBACK_SCREENSHOT_PREFIX,
  FEEDBACK_ELEMENT_IMAGE_PREFIX,
] as const;
type ImagePrefix = (typeof IMAGE_PREFIXES)[number];

const toFeedbackId = (key: string): string =>
  key.slice(FEEDBACK_ELEMENT_IMAGE_PREFIX.length);

const isImageKey = (prefix: ImagePrefix, key: string): boolean =>
  prefix === FEEDBACK_SCREENSHOT_PREFIX
    ? isScreenshotKey(key)
    : isValidUlid(toFeedbackId(key));

/** 渡したキーのうち、投稿に付いているもの */
const findKeysInUse = async (
  env: DiscordBotEnv,
  prefix: ImagePrefix,
  keys: string[],
): Promise<Result<string[]>> => {
  if (prefix === FEEDBACK_SCREENSHOT_PREFIX) {
    const posts = await fetchPostsByScreenshot(env, keys);
    if (!posts.success) return posts;
    return ok(posts.data.flatMap(({ screenshot_url }) => screenshot_url ?? []));
  }
  const posts = await fetchPostsById(env, keys.map(toFeedbackId));
  if (!posts.success) return posts;
  return ok(posts.data.map(({ feedback_id }) => elementImageKey(feedback_id)));
};

const listImages = async (
  prefix: ImagePrefix,
  cursor: string | undefined,
): Promise<Result<R2Objects>> => {
  try {
    return ok(
      await (workerEnv as DiscordBotBuckets).FEEDBACK_SCREENSHOTS.list({
        prefix,
        limit: IMAGES_PER_PAGE,
        ...(isNil(cursor) ? {} : { cursor }),
      }),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('画像の一覧の取得で例外'));
  }
};

/**
 * 置いてから24時間たち、どの投稿にも付いていない画像を探す。
 * 一覧か DB を一度でも読めなければ、途中までの結果も返さず失敗にする（使われている画像を含めないため）。
 * アプリが付ける形でないキーは、何の画像か分からないので対象にしない
 */
export const findUnusedImages = async (
  env: DiscordBotEnv,
  now: Date,
): Promise<Result<UnusedImages>> => {
  const unusedKeys: string[] = [];
  let checked = 0;
  let pages = 0;
  for (const prefix of IMAGE_PREFIXES) {
    let cursor: string | undefined;
    do {
      if (pages >= MAX_PAGES)
        return ok({ checked, unusedKeys, isTruncated: true });
      pages += 1;
      const page = await listImages(prefix, cursor);
      if (!page.success) return page;
      const { objects } = page.data;
      checked += objects.length;
      cursor = page.data.truncated ? page.data.cursor : undefined;

      const keys = objects
        .filter(
          ({ key, uploaded }) =>
            isImageKey(prefix, key) &&
            now.getTime() - uploaded.getTime() >= MIN_AGE_MS,
        )
        .map(({ key }) => key);
      if (isEmpty(keys)) continue;
      const inUse = await findKeysInUse(env, prefix, keys);
      if (!inUse.success) return inUse;
      unusedKeys.push(...keys.filter((key) => !inUse.data.includes(key)));
    } while (!isNil(cursor));
  }
  return ok({ checked, unusedKeys, isTruncated: false });
};
