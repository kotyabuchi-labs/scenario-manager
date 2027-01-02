'use client';

import { SignOut } from '@phosphor-icons/react/ssr';

import { LinkFailure } from './LinkFailure';
import { LoginMethodRow } from './LoginMethodRow';
import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';
import { WithdrawalDialog } from './WithdrawalDialog/WithdrawalDialog';

import { Button } from '@/components/elements/button/button';
import { useLogout } from '@/hooks/useLogout';
import { LOGIN_PROVIDERS, type LoginProvider } from '@/lib/loginProvider';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { LinkResult } from '@/store/linkResult';
import type { SettingsViewModel } from '../viewModel';

type AccountSectionProps = SettingsViewModel['account'] &
  Pick<SettingsViewModel, 'loginMethods'> & {
    linkResult: LinkResult | null;
    /** 認証の画面を開いている途中の方法。無ければ null */
    startingProvider: LoginProvider | null;
    onLink: (provider: LoginProvider) => void;
  };

const { id, label } = SETTINGS_SECTIONS.account;
const TITLE_ID = `${id}-title`;

/** ログインしているアカウントの情報とログアウト操作を表示する。 */
export const AccountSection = ({
  loginMethods,
  roleLabel,
  registeredDate,
  linkResult,
  startingProvider,
  onLink,
}: AccountSectionProps) => {
  const { isPending, handleLogout } = useLogout();

  return (
    <section id={id} className={settings_section} aria-labelledby={TITLE_ID}>
      <h2 id={TITLE_ID} className={settings_sectionTitle}>
        {label}
      </h2>
      <dl className={styles.account_details}>
        <div className={styles.account_row}>
          <dt>ログイン方法</dt>
          <dd>
            <ul>
              {LOGIN_PROVIDERS.map((provider) => (
                <LoginMethodRow
                  key={provider}
                  provider={provider}
                  method={loginMethods[provider]}
                  linkResult={linkResult}
                  isLinkStarting={provider === startingProvider}
                  onLink={() => onLink(provider)}
                />
              ))}
            </ul>
            <LinkFailure linkResult={linkResult} section="account" />
          </dd>
        </div>
        <div className={styles.account_row}>
          <dt>権限</dt>
          <dd>{roleLabel}</dd>
        </div>
        <div className={styles.account_row}>
          <dt>登録日</dt>
          <dd>{registeredDate}</dd>
        </div>
      </dl>
      <div className={styles.account_actions}>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="sm"
          loading={isPending}
          prefix={<SignOut aria-hidden="true" />}
          onClick={handleLogout}
        >
          ログアウト
        </Button>
        <WithdrawalDialog />
      </div>
    </section>
  );
};
