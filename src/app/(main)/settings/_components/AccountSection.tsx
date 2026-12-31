'use client';

import { SignOut } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { SETTINGS_SECTIONS } from './sections';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { useLogout } from '@/hooks/useLogout';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

import type { SettingsViewModel } from '../viewModel';

type AccountSectionProps = SettingsViewModel['account'];

const { id, label } = SETTINGS_SECTIONS.account;
const TITLE_ID = `${id}-title`;

/** ログインしているアカウントの情報とログアウト操作を表示する。 */
export const AccountSection = ({
  discordName,
  roleLabel,
  registeredDate,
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
          <dd className={styles.account_login}>
            <span className={styles.account_icon}>
              <DiscordIcon size={22} aria-hidden />
            </span>
            <span>
              {isNil(discordName) ? 'Discord' : `Discord（${discordName}）`}
            </span>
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
      <div>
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
      </div>
    </section>
  );
};
