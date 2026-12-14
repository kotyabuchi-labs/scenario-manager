import { isNil } from 'ramda';

import { getAvatar } from '@/lib/storage/discordAvatar';
import { isAvatarKey } from '@/lib/storage/discordAvatarRules';

/** 写した名前にハッシュが入っていて中身が変わらないため、長く使い回させる */
const AVATAR_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/**
 * R2 に写した Discord のアイコンを返す。
 * アイコンは Discord でも公開されている情報なので、ログインを求めない。
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const key = `avatars/${(await params).key.join('/')}`;
  if (!isAvatarKey(key)) {
    return new Response(null, { status: 404 });
  }

  const result = await getAvatar(key);
  if (!result.success) {
    return new Response(null, { status: 500 });
  }
  const object = result.data;
  if (isNil(object)) {
    return new Response(null, { status: 404 });
  }

  return new Response(object.body, {
    headers: {
      'Content-Type':
        object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': AVATAR_CACHE_CONTROL,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
