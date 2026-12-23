import { NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { hasElementImage } from '@/app/(main)/feedback/adapter';
import { getElementImage } from '@/lib/storage/feedbackElementImages';
import { FEEDBACK_IMAGE_TYPES } from '@/lib/storage/feedbackImageRules';
import { createClient } from '@/lib/supabase/server';
import { isValidUlid } from '@/lib/validateUlid';

export const dynamic = 'force-dynamic';

/** 運営に、フィードバックに付いた要素の画像を返す。運営以外には、画像があることも知らせない。 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ feedbackId: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (isNil(user)) {
    return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 });
  }

  const { feedbackId } = await params;
  if (!isValidUlid(feedbackId)) return new Response(null, { status: 404 });

  const hasImage = await hasElementImage(feedbackId);
  if (!hasImage.success) return new Response(null, { status: 500 });
  if (!hasImage.data) return new Response(null, { status: 404 });

  const image = await getElementImage(feedbackId);
  if (!image.success) return new Response(null, { status: 500 });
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
