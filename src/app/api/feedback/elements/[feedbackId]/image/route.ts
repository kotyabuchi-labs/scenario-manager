import { isNil } from 'ramda';

import { hasElementImage } from '@/app/(main)/feedback/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getElementImage } from '@/lib/storage/feedbackElementImages';
import { FEEDBACK_IMAGE_TYPES } from '@/lib/storage/feedbackImageRules';
import { isValidUlid } from '@/lib/validateUlid';

export const dynamic = 'force-dynamic';

/** 投稿か保存先を確かめられなかったときの応答。原因は、取得する側がログに残す。 */
const loadFailureResponse = () =>
  Response.json(
    { error: '画像を取得できませんでした。時間をおいて再度お試しください' },
    { status: 503 },
  );

/** 運営に、フィードバックに付いた要素の画像を返す。運営以外には、画像があることも知らせない。 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ feedbackId: string }> },
) {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);

  const { feedbackId } = await params;
  if (!isValidUlid(feedbackId)) return new Response(null, { status: 400 });

  const hasImage = await hasElementImage(feedbackId);
  if (!hasImage.success) return loadFailureResponse();
  if (!hasImage.data) return new Response(null, { status: 404 });

  const image = await getElementImage(feedbackId);
  if (!image.success) return loadFailureResponse();
  if (isNil(image.data)) return new Response(null, { status: 404 });

  const { body, httpMetadata } = image.data;
  return new Response(body, {
    headers: {
      // 画像として保存したもの以外は、ブラウザーに中身を解釈させない
      'Content-Type':
        FEEDBACK_IMAGE_TYPES.find(
          (type) => type === httpMetadata?.contentType,
        ) ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
