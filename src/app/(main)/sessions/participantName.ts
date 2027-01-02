import { isNil } from 'ramda';

import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';

import type { UserRow } from '@/db/helpers';

/** 参加者の表示名。表示名が空ならユーザーID、退会した人（null）は「退会した利用者」 */
export const participantName = ({
  user,
}: {
  user: Pick<UserRow, 'nickname' | 'userName'> | null;
}): string =>
  isNil(user) ? WITHDRAWN_USER_NAME : user.nickname || user.userName;
