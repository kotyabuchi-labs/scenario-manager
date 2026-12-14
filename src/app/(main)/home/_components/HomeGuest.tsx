'use client';

import * as styles from '../styles';

import { useAuthPrompt } from '@/components/blocks/AuthPrompt';
import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Button } from '@/components/elements/button/button';

export const HomeGuest = () => {
  const openAuthPrompt = useAuthPrompt();

  return (
    <>
      <h1 className={styles.srOnly}>ホーム</h1>
      <BrowsePanel layout="list" aria-labelledby="home-guest-title">
        <div className={styles.statusContent}>
          <h2 id="home-guest-title" className={styles.statusTitle}>
            ホームはログイン後に利用できます
          </h2>
          <p className={styles.statusDescription}>
            参加予定のセッションや最近の活動を、ここでまとめて確認できます。
          </p>
          <Button
            status="primary"
            onClick={() =>
              openAuthPrompt({
                message: 'ホームを見るにはログインが必要です。',
                returnTo: '/home',
              })
            }
          >
            ログイン / 新規登録
          </Button>
        </div>
      </BrowsePanel>
    </>
  );
};
