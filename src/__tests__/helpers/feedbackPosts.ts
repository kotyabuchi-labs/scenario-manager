import { isNil } from 'ramda';

import type { NotificationActors } from '../../../e2e/fixtures/actors';

/** 各形式の先頭バイト。サーバーは申告された形式ではなく、中身で判定する。 */
const SIGNATURES = {
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff, 0xe0],
  'image/webp': [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50],
  'image/gif': [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
} as const;

/** 指定した形式の先頭バイトを持つ、size バイトの画像ファイルを作る。 */
export const imageFile = (
  type: keyof typeof SIGNATURES,
  size = 64,
  declaredType: string = type,
) => {
  const bytes = new Uint8Array(size);
  bytes.set(SIGNATURES[type]);
  return new File([bytes], 'image', { type: declaredType });
};

/** その利用者が投稿したフィードバックを、本人のJWTで読む。 */
export const readOwnPosts = async ({
  client,
  identity,
}: NotificationActors['creator-only']) => {
  const { data, error } = await client
    .from('feedbacks')
    .select('*')
    .eq('user_id', identity.appUserId);
  if (!isNil(error) || isNil(data))
    throw new Error('利用者JWTによる投稿の観測に失敗しました');
  return data;
};

/** 投稿に付いた要素を、運営のJWTで読む。要素を読めるのは運営だけ。 */
export const readElementsAsModerator = async (
  { moderator }: NotificationActors,
  feedbackIds: readonly string[],
) => {
  const { data, error } = await moderator.client
    .from('feedback_elements')
    .select('*')
    .in('feedback_id', [...feedbackIds]);
  if (!isNil(error) || isNil(data))
    throw new Error('運営のJWTによる要素の観測に失敗しました');
  return data;
};
