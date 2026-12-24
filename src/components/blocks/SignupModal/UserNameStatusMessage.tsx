import { CheckCircle } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { USER_NAME_TAKEN_MESSAGE } from '@/lib/profileFields';

import type { UserNameStatus } from './useUserNameCheck';

type UserNameStatusMessageProps = {
  id: string;
  status: UserNameStatus | undefined;
};

/** ユーザーIDを使えるかの確認結果。文言の変化が読み上げられるよう、結果が無いときも要素を置く。 */
export const UserNameStatusMessage = ({
  id,
  status,
}: UserNameStatusMessageProps) => (
  <output id={id} className={styles.userNameStatus({ status })}>
    {status === 'checking' && '確認中...'}
    {status === 'available' && (
      <>
        <CheckCircle size={14} aria-hidden />
        使用可能
      </>
    )}
    {status === 'taken' && USER_NAME_TAKEN_MESSAGE}
  </output>
);
