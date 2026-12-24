import { isNil } from 'ramda';

import { imageLoadFailureResponse } from '../../imageLoadFailureResponse';

import { isScreenshotKeyReferenced } from '@/app/(main)/feedback/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { FEEDBACK_IMAGE_TYPES } from '@/lib/storage/feedbackImageRules';
import { FEEDBACK_SCREENSHOT_EXTENSIONS } from '@/lib/storage/feedbackScreenshotRules';
import {
  getScreenshot,
  isScreenshotKey,
} from '@/lib/storage/feedbackScreenshots';

export const dynamic = 'force-dynamic';

/** 登録済みの利用者に、フィードバックで参照されている画像を返す。 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);

  const key = (await params).key.join('/');
  if (!isScreenshotKey(key)) return new Response(null, { status: 404 });

  const referenced = await isScreenshotKeyReferenced(key);
  if (!referenced.success) return imageLoadFailureResponse();
  if (!referenced.data) return new Response(null, { status: 404 });

  const result = await getScreenshot(key);
  if (!result.success) {
    return new Response(null, { status: 500 });
  }
  const object = result.data;
  if (isNil(object)) {
    return new Response(null, { status: 404 });
  }

  const contentType =
    object.httpMetadata?.contentType ??
    FEEDBACK_IMAGE_TYPES.find((type) =>
      key.endsWith(`.${FEEDBACK_SCREENSHOT_EXTENSIONS[type]}`),
    ) ??
    'application/octet-stream';

  return new Response(object.body, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
