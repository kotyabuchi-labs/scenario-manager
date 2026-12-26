import type { FollowPeople } from '../../follow/adapter';

type FollowKind = keyof FollowPeople;

const FOLLOW_LABELS = {
  following: { title: 'フォロー中', empty: 'まだ誰もフォローしていません' },
  followers: { title: 'フォロワー', empty: 'まだフォロワーはいません' },
} as const satisfies Record<FollowKind, { title: string; empty: string }>;

export type { FollowKind };
export { FOLLOW_LABELS };
