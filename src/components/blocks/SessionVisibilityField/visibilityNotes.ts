import type { Enums } from '@/db/types';

/** 公開範囲ごとの、募集が誰にどう見えるかの説明 */
export const SESSION_VISIBILITY_NOTES: Record<
  Enums<'session_visibility'>,
  string
> = {
  PUBLIC: '誰でも募集一覧から見られます。',
  FOLLOWERS_ONLY: 'GMのフォロワーだけが見られます。',
  LINK_ONLY: '募集の一覧や検索には表示されません。',
};
