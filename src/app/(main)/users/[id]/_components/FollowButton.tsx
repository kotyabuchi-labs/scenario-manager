'use client';

import { setFollowAction } from '../follow/actions';
import {
  FOLLOW_FAILED_SUMMARY,
  FOLLOW_UNKNOWN_MESSAGE,
} from '../follow/messages';
import * as styles from './styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { usePreferenceToggle } from '@/hooks/usePreferenceToggle';

import type { UserViewModel } from '../viewModel';

type FollowButtonProps = Pick<UserViewModel['user'], 'userId' | 'nickname'> & {
  isFollowing: boolean;
  isLoggedIn: boolean;
};

/** ほかの利用者をフォローする・やめるボタン。未ログインで押したら、ログインの案内を開く。 */
export const FollowButton = ({
  userId,
  nickname,
  isFollowing,
  isLoggedIn,
}: FollowButtonProps) => {
  const { pressed, isPending, toggle } = usePreferenceToggle({
    operation: `follow:${userId}`,
    value: isFollowing,
    onToggle: (next) => setFollowAction(userId, next),
    // ボタンの値は、保存と一緒に読み直したページから受け取る
    onSaved: () => markSessionListsDirty(),
    errorMessage: FOLLOW_FAILED_SUMMARY,
    unknownMessage: FOLLOW_UNKNOWN_MESSAGE,
    isLoggedIn,
    loginMessage: 'フォローするにはログインが必要です。',
  });
  const label = pressed ? 'フォロー中' : 'フォローする';

  return (
    <Button
      type="button"
      size="md"
      variant={pressed ? 'subtle' : 'solid'}
      status={pressed ? 'secondary' : 'primary'}
      className={styles.follow_button}
      onClick={() => toggle()}
      aria-disabled={isPending}
      // 見える文字を名前にも含める。状態は名前で伝わるので aria-pressed は付けない
      aria-label={`${nickname}さんを${label}`}
    >
      {label}
    </Button>
  );
};

export type { FollowButtonProps };
