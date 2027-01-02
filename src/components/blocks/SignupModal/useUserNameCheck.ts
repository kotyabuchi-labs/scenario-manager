import { useState } from 'react';
import { isNil } from 'ramda';

import { api } from '@/lib/api/client';
import { readResult } from '@/lib/api/readResult';
import { userNameSchema } from '@/lib/profileFields';

type UserNameStatus = 'checking' | 'available' | 'taken';

type UserNameCheck = {
  userName: string;
  /** 確認が終わらなかったときは無い。 */
  status?: UserNameStatus;
};

/** ユーザーIDを使えるかの確認。結果は、確かめた値が欄に入っている間だけ返す。 */
export const useUserNameCheck = (userName: string) => {
  const [check, setCheck] = useState<UserNameCheck | null>(null);
  const current = check?.userName === userName ? check : null;

  const checkUserName = async () => {
    if (!isNil(current?.status) || !userNameSchema.safeParse(userName).success)
      return;
    setCheck({ userName, status: 'checking' });

    let next: UserNameCheck = { userName };
    try {
      const result = await readResult(
        api.signup['user-name'].$get({ query: { userName } }),
      );
      if (result.success)
        next = { userName, status: result.data ? 'available' : 'taken' };
    } catch {
      // 登録のときにも重複を確かめるので、結果を出さずに入力を続けてもらう
    }
    // 待つ間に別の値を確かめ始めていたら、古い結果で上書きしない
    setCheck((latest) => (latest?.userName === userName ? next : latest));
  };

  return { status: current?.status, checkUserName };
};

export type { UserNameStatus };
