'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import {
  AUTH_WINDOW_NAME,
  getAuthWindowFeatures,
  startAuthFlow,
} from '@/lib/startAuthFlow';
import { createClient } from '@/lib/supabase/client';
import {
  type LinkResult,
  linkResultAtom,
  setLinkResultAtom,
} from '@/store/linkResult';
import { loginPopupAtom, setLoginPopupAtom } from '@/store/loginPopup';
import { screenCoverCountAtom } from '@/store/screenCover';

import type { LinkSection } from '@/lib/authFlow';
import type { LoginProvider } from '@/lib/loginProvider';

const logger = getAppLogger(['app', 'auth']);

/** ログイン中の利用者に、別のログイン方法を足す。結果は AuthPopupListener から届く。 */
export const useLinkAccount = () => {
  const received = useAtomValue(linkResultAtom);
  const setReceived = useSetAtom(setLinkResultAtom);
  const popup = useAtomValue(loginPopupAtom);
  const isCovered = useAtomValue(screenCoverCountAtom) > 0;
  const isBehind = !isNil(popup) || isCovered;
  const setLoginPopup = useSetAtom(setLoginPopupAtom);
  const [result, setResult] = useState(isBehind ? null : received);
  /** 認証の画面の行き先を待つ間だけ、押した「連携」を覚える */
  const [starting, setStarting] = useState<Pick<
    LinkResult,
    'provider' | 'section'
  > | null>(null);

  // ダイアログの後ろには知らせもフォーカスも届かないので、閉じてから見せる。
  // 画面を離れて戻ったときに前の結果を出さないよう、受け取ったらこの画面だけで持つ
  useEffect(() => {
    if (isNil(received) || isBehind) return;
    setResult(received);
    setReceived(null);
  }, [received, isBehind, setReceived]);

  const link = useCallback(
    async (provider: LoginProvider, section: LinkSection) => {
      if (!isNil(starting)) return;
      setResult(null);
      setStarting({ provider, section });
      try {
        const supabase = createClient();
        const isPopup = startAuthFlow({ provider, linkFrom: section });
        // 行き先は通信しないと決まらない。待ったあとに開くと止めるブラウザーがあるので、押した時点で開いておく
        const opened = isPopup
          ? window.open('', AUTH_WINDOW_NAME, getAuthWindowFeatures())
          : null;
        if (isPopup && isNil(opened))
          throw new Error('別ウィンドウを開けませんでした');
        if (!isNil(opened))
          setLoginPopup({ window: opened, provider, isLinking: true });

        const { data, error } = await supabase.auth.linkIdentity({
          provider,
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            skipBrowserRedirect: isPopup,
          },
        });
        // 待つ間に取りやめた
        if (opened?.closed) return;
        if (!isNil(error)) throw error;
        if (!isNil(opened)) {
          if (isNil(data.url))
            throw new Error('認証の画面の行き先がありません');
          window.open(data.url, AUTH_WINDOW_NAME, getAuthWindowFeatures());
        }
      } catch (error) {
        logger.error`${provider} の連携を始められませんでした: ${error}`;
        setLoginPopup(null);
        setReceived({ provider, section, status: 'failed' });
      } finally {
        setStarting(null);
      }
    },
    [starting, setLoginPopup, setReceived],
  );

  return { result, starting, link };
};
