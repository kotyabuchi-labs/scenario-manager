import { isNil } from 'ramda';

import type { UserRow } from '@/db/helpers';

/** 退会した人の呼び方。退会した人の行は読み出せず、埋め込んだ利用者が null になる */
export const WITHDRAWN_USER_NAME = '退会した利用者';

/** 敬称を付けない名前 */
export const userNickname = (
  user: Pick<UserRow, 'nickname'> | null | undefined,
): string => user?.nickname ?? WITHDRAWN_USER_NAME;

/** 敬称を付けた名前。退会した人には敬称を付けない */
export const userLabel = (user: Pick<UserRow, 'nickname'> | null): string =>
  isNil(user) ? WITHDRAWN_USER_NAME : `${user.nickname}さん`;
