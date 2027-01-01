'use client';

import { useEffect, useRef } from 'react';
import { isNil } from 'ramda';

import { LinkButton } from './LinkButton';
import { hasLinkFailed } from './linkFailureMessage';
import * as styles from './styles';

import { LoginProviderIcon } from '@/components/elements/LoginProviderIcon';
import { LOGIN_PROVIDER_NAMES, type LoginProvider } from '@/lib/loginProvider';

import type { LoginMethods } from '@/lib/supabase/signupAccount';
import type { LinkResult } from '@/store/linkResult';

type LoginMethodRowProps = {
  provider: LoginProvider;
  /** 連携していなければ null */
  method: LoginMethods[LoginProvider];
  /** この欄に関係する連携の結果。無ければ null */
  linkResult: LinkResult | null;
  isLinkStarting: boolean;
  onLink: () => void;
};

/** ログイン方法の1つの行。連携していれば使っているアカウント、していなければ「連携」を出す。 */
export const LoginMethodRow = ({
  provider,
  method,
  linkResult,
  isLinkStarting,
  onLink,
}: LoginMethodRowProps) => {
  const rowRef = useRef<HTMLLIElement>(null);
  const isLinked = !isNil(method);
  const isResultOfRow = linkResult?.provider === provider;
  // Discord は「Discord連携」の節の DM 通知へ移す
  const shouldFocus =
    isLinked &&
    isResultOfRow &&
    linkResult.status === 'linked' &&
    provider === 'google';

  useEffect(() => {
    if (shouldFocus) rowRef.current?.focus();
  }, [shouldFocus]);

  return (
    <li ref={rowRef} tabIndex={-1} className={styles.loginMethod_row}>
      <LoginProviderIcon provider={provider} />
      <span className={styles.loginMethod_text}>
        <span>{LOGIN_PROVIDER_NAMES[provider]}</span>
        {isLinked && (
          <span className={styles.loginMethod_account}>
            {method.accountName ?? '連携済み'}
          </span>
        )}
      </span>
      {!isLinked && (
        <LinkButton
          provider={provider}
          isStarting={isLinkStarting}
          hasFailed={isResultOfRow && hasLinkFailed(linkResult, 'account')}
          onClick={onLink}
        />
      )}
    </li>
  );
};
