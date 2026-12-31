import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { POST_FAILED_MESSAGE } from './messages';

import {
  createFeedback,
  type DuplicatePost,
  isFeedbackSaved,
} from '@/app/(main)/feedback/adapter';
import { type ActionFailure, toActionFailure } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { putElementImage } from '@/lib/storage/feedbackElementImages';
import { deleteFeedbackImages } from '@/lib/storage/feedbackImages';
import { putScreenshot } from '@/lib/storage/feedbackScreenshots';
import { err, ok, type Result } from '@/types/result';

import type { Database } from '@/db/types';
import type { FeedbackContext, FeedbackFormValues } from './schema';

type CreateFeedbackArgs = Parameters<typeof createFeedback>[0];
type ElementColumns = Omit<
  Database['public']['Tables']['feedback_elements']['Insert'],
  'feedback_id'
>;

export type CreateFeedbackResult = { feedbackId: string };

const logger = getAppLogger(['app', 'feedback']);

/**
 * 画像を置いてから、投稿と要素を保存する。
 * 途中で失敗したら置いた画像を消し、投稿と画像のどちらも残さない。
 */
export const saveFeedback = async ({
  category,
  title,
  description,
  screenshot,
  element,
  pageUrl,
  browserInfo,
  appVersion,
}: FeedbackFormValues & FeedbackContext): Promise<
  Result<CreateFeedbackResult, ActionFailure | DuplicatePost>
> => {
  const feedbackId = ulid();
  const args: CreateFeedbackArgs = {
    p_feedback_id: feedbackId,
    p_category: category,
    p_title: title,
    p_description: description,
  };
  if (!isNil(pageUrl)) args.p_page_url = pageUrl;
  if (!isNil(browserInfo)) args.p_browser_info = browserInfo;
  if (!isNil(appVersion)) args.p_app_version = appVersion;

  const imageKeys: string[] = [];
  if (!isNil(screenshot)) {
    const upload = await putScreenshot(screenshot);
    if (!upload.success) {
      return err({ message: 'スクリーンショットを保存できませんでした' });
    }
    imageKeys.push(upload.data);
    args.p_screenshot_url = upload.data;
  }
  if (!isNil(element)) {
    if (!isNil(element.image)) {
      const upload = await putElementImage(feedbackId, element.image);
      if (!upload.success) {
        await deleteFeedbackImages(imageKeys);
        return err({ message: '選んだ要素の画像を保存できませんでした' });
      }
      imageKeys.push(upload.data);
    }
    args.p_element = {
      label: element.label,
      kind: element.kind,
      selector: element.selector,
      position_x: element.positionX,
      position_y: element.positionY,
      width: element.width,
      height: element.height,
      has_image: !isNil(element.image),
    } satisfies ElementColumns;
  }

  const created = await createFeedback(args);
  if (created.success) return ok({ feedbackId });

  const isDuplicate = 'previousPost' in created.error;
  // 投稿の題名をログに残さないよう、断った理由だけを書く
  logger.error`フィードバックを保存できませんでした（feedbackId: ${feedbackId}）: ${isDuplicate ? created.error.message : created.error}`;
  // 保存できたのに応答だけが途切れることがある。画像を消す前に、投稿の有無を確かめる
  const saved = await isFeedbackSaved(feedbackId);
  if (saved.success && saved.data) return ok({ feedbackId });
  if (saved.success) {
    await deleteFeedbackImages(imageKeys);
  } else {
    logger.error`投稿の有無を確かめられないため、画像を残しました（${imageKeys}）: ${saved.error}`;
  }
  return err(
    'previousPost' in created.error
      ? created.error
      : toActionFailure(created.error, POST_FAILED_MESSAGE),
  );
};
