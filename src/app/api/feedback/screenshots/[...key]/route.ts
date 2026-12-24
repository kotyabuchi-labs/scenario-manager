import { NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { isScreenshotKeyReferenced } from '@/app/(main)/feedback/adapter';
import { FEEDBACK_IMAGE_TYPES } from '@/lib/storage/feedbackImageRules';
import { FEEDBACK_SCREENSHOT_EXTENSIONS } from '@/lib/storage/feedbackScreenshotRules';
import {
  getScreenshot,
  isScreenshotKey,
} from '@/lib/storage/feedbackScreenshots';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** ログイン済みのユーザーに、フィードバックで参照されている画像を返す。 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (isNil(user)) {
    return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 });
  }

  const key = (await params).key.join('/');
  if (!isScreenshotKey(key) || !(await isScreenshotKeyReferenced(key))) {
    return new Response(null, { status: 404 });
  }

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
