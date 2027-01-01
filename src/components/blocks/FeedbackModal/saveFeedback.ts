import { isNil } from 'ramda';

import { POST_FAILED_MESSAGE } from './messages';

import {
  createFeedback,
  type DuplicatePost,
  getSavedFeedback,
} from '@/app/(main)/feedback/adapter';
import {
  type ActionFailure,
  idTakenError,
  toActionFailure,
} from '@/lib/actionFailure';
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

type NewFeedback = FeedbackFormValues &
  FeedbackContext & { feedbackId: string; userId: string };

const logger = getAppLogger(['app', 'feedback']);

/** その ID の投稿が、もうあるか。本人の投稿なら、応答が途切れて送り直されたもの */
export const findSavedPost = async (feedbackId: string, userId: string) => {
  const saved = await getSavedFeedback(feedbackId);
  if (!saved.success) return saved;
  if (isNil(saved.data)) return ok(null);
  return ok({
    isOwn: saved.data.user_id === userId,
    screenshotKey: saved.data.screenshot_url,
  });
};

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
  feedbackId,
  userId,
}: NewFeedback): Promise<Result<void, ActionFailure | DuplicatePost>> => {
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
  if (created.success) return ok(undefined);

  const isDuplicate = 'previousPost' in created.error;
  // 投稿の題名をログに残さないよう、断った理由だけを書く
  logger.error`フィードバックを保存できませんでした（feedbackId: ${feedbackId}）: ${isDuplicate ? created.error.message : created.error}`;
  // 保存できたのに応答だけが途切れることがある。画像を消す前に、投稿の有無を確かめる
  const saved = await findSavedPost(feedbackId, userId);
  if (saved.success && !isNil(saved.data)) {
    // 要素の画像のキーは投稿の ID から決まり、保存されている投稿のものなので消さない。
    // スクリーンショットは、その投稿が使っていなければ、こちらで置いた余りなので消す
    if (
      !isNil(args.p_screenshot_url) &&
      args.p_screenshot_url !== saved.data.screenshotKey
    )
      await deleteFeedbackImages([args.p_screenshot_url]);
    return saved.data.isOwn
      ? ok(undefined)
      : err(toActionFailure(idTakenError(), POST_FAILED_MESSAGE));
  }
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
