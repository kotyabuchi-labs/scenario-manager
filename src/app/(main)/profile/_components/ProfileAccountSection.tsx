'use client';

import { useTransition } from 'react';
import { SignOut } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { logout } from '@/app/(auth)/logout/actions';
import { Button } from '@/components/elements/button/button';
import { DiscordIcon } from '@/components/elements/DiscordIcon';

import type { ProfileAccount } from '../viewModel';

type ProfileAccountSectionProps = ProfileAccount & {
  isSaving: boolean;
};

/** ログインしているアカウントの情報とログアウト操作を表示する。 */
export const ProfileAccountSection = ({
  discordName,
  roleLabel,
  registeredDate,
  isSaving,
}: ProfileAccountSectionProps) => {
  const [isPending, startTransition] = useTransition();

  return (
    <section
      className={styles.form_section}
      aria-labelledby="profile-account-title"
    >
      <h2 id="profile-account-title" className={styles.section_title}>
        アカウント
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
      <div className={styles.account_actions}>
        <p>この端末からログアウトします。</p>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="sm"
          disabled={isSaving}
          loading={isPending}
          prefix={<SignOut aria-hidden="true" />}
          onClick={() => startTransition(logout)}
        >
          ログアウト
        </Button>
      </div>
    </section>
  );
};
