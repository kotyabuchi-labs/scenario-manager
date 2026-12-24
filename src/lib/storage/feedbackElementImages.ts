import { isNil } from 'ramda';

import {
  FEEDBACK_ELEMENT_IMAGE_MAX_SIZE,
  FEEDBACK_IMAGE_TYPES,
} from './feedbackImageRules';
import { getFeedbackImageBucket } from './feedbackImages';
import { detectImageType } from './imageType';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

const logger = getAppLogger(['app', 'feedback']);

/**
 * 要素の見た目の画像のキー。
 * 投稿者は要素の行を読めないので、投稿を消すときにも決められるよう、投稿の ID だけから作る。
 */
export const elementImageKey = (feedbackId: string): string =>
  `feedback-elements/${feedbackId}`;

/** 要素の見た目の画像を、大きさと中身の形式を確かめてから R2 に保存し、キーを返す。 */
export const putElementImage = async (
  feedbackId: string,
  image: File,
): Promise<Result<string>> => {
  if (image.size > FEEDBACK_ELEMENT_IMAGE_MAX_SIZE) {
    return err(new Error('要素の画像が大きすぎます'));
  }

  try {
    const body = await image.arrayBuffer();
    const detected = detectImageType(new Uint8Array(body));
    const contentType = FEEDBACK_IMAGE_TYPES.find((type) => type === detected);
    if (isNil(contentType) || contentType !== image.type) {
      return err(new Error('要素の画像の形式が正しくありません'));
    }
    const key = elementImageKey(feedbackId);
    await getFeedbackImageBucket().put(key, body, {
      httpMetadata: { contentType },
    });
    return ok(key);
  } catch (error) {
    logger.error`要素の画像を保存できませんでした（feedbackId: ${feedbackId}）: ${error}`;
    return err(new Error('要素の画像を保存できませんでした'));
  }
};

/** 要素の見た目の画像を R2 から取得する。無ければ null を返す。 */
export const getElementImage = async (
  feedbackId: string,
): Promise<Result<R2ObjectBody | null>> => {
  try {
    return ok(await getFeedbackImageBucket().get(elementImageKey(feedbackId)));
  } catch (error) {
    logger.error`要素の画像を取得できませんでした（feedbackId: ${feedbackId}）: ${error}`;
    return err(new Error('要素の画像を取得できませんでした'));
  }
};
