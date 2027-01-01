import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { LoginProviderIcon } from '@/components/elements/LoginProviderIcon';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';

type SignupAccountRowProps = {
  provider: LoginProvider;
  /** アカウントを見分けるための名前。取得できなければ null */
  accountName: string | null;
  isRestarting: boolean;
  onRestart: () => void;
};

/** いま使っているアカウントを示し、間違えて選んだ人がログインからやり直せるようにする。 */
export const SignupAccountRow = ({
  provider,
  accountName,
  isRestarting,
  onRestart,
}: SignupAccountRowProps) => {
  const providerName = LOGIN_PROVIDER_NAMES[provider];

  return (
    <div className={styles.accountRow}>
      <span
        role="img"
        aria-label={`${providerName}でログイン中`}
        className={styles.accountRow_mark}
      >
        <LoginProviderIcon provider={provider} />
      </span>
      <span className={styles.accountRow_name}>
        {accountName ?? providerName}
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        status="secondary"
        loading={isRestarting}
        onClick={onRestart}
      >
        別の方法でログイン
      </Button>
    </div>
  );
};
