import { useId } from 'react';
import { GearSix, PencilSimple } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { FollowButton } from './FollowButton';
import { FollowPeople } from './FollowPeople';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Avatar } from '@/components/elements/avatar';
import { LinkButton } from '@/components/elements/link-button';
import { Pill } from '@/components/elements/Pill';

import type { Ref } from 'react';
import type { UserViewModel } from '../viewModel';

type UserProfilePanelProps = Pick<
  UserViewModel,
  | 'user'
  | 'isOwnProfile'
  | 'follow'
  | 'memberSince'
  | 'lastLoginDate'
  | 'playStats'
  | 'reviewCount'
> & { titleRef?: Ref<HTMLHeadingElement> };

const systemTones = ['blue', 'purple', 'gray'] as const;

/** 公開プロフィールと活動の概要を表示する。 */
export const UserProfilePanel = ({
  user,
  isOwnProfile,
  follow,
  memberSince,
  lastLoginDate,
  playStats,
  reviewCount,
  titleRef,
}: UserProfilePanelProps) => {
  const headingId = useId();
  const { userId, nickname, userName, bio, image } = user;
  const { gmCount, plCount, frequentSystems } = playStats;
  const stats = [
    { label: 'GM', value: gmCount },
    { label: 'PL', value: plCount },
    { label: 'レビュー', value: reviewCount },
  ];

  return (
    <BrowsePanel layout="list" aria-labelledby={headingId}>
      <div className={styles.profile_body}>
        <div className={styles.profile_identity}>
          <Avatar
            size="2xl"
            tone="neutral"
            src={image ?? ''}
            initial={Array.from(nickname.trim())[0] ?? ''}
            alt={`${nickname}のプロフィール画像`}
          />
          <h1
            ref={titleRef}
            tabIndex={-1}
            id={headingId}
            className={styles.profile_name}
          >
            {nickname}
          </h1>
          <span className={styles.profile_handle}>@{userName}</span>
          {follow.type === 'other' ? (
            <FollowButton
              userId={userId}
              nickname={nickname}
              isFollowing={follow.isFollowing}
              isLoggedIn={follow.isLoggedIn}
            />
          ) : null}
        </div>
        {follow.type === 'own' ? <FollowPeople people={follow.people} /> : null}

        <p className={styles.profile_bio}>
          {bio?.trim() ? bio : '自己紹介はまだありません'}
        </p>

        <dl className={styles.profile_stats}>
          {stats.map(({ label, value }) => (
            <div key={label} className={styles.profile_stat}>
              <dt className={styles.profile_statLabel}>{label}</dt>
              <dd className={styles.profile_statValue}>{value}</dd>
            </div>
          ))}
        </dl>

        {frequentSystems.length > 0 ? (
          <div className={styles.profile_systems}>
            <p>よく遊ぶシステム</p>
            <ul className={styles.profile_systemList}>
              {frequentSystems.map(({ name }, index) => (
                <li key={name}>
                  <Pill tone={systemTones[index] ?? 'gray'} size="xs">
                    {name}
                  </Pill>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className={styles.profile_membership}>
          {memberSince}から利用
          {!isNil(lastLoginDate) ? `・最終ログイン ${lastLoginDate}` : null}
        </p>

        {isOwnProfile ? (
          <div className={styles.profile_settingsLinks}>
            <LinkButton
              href="/profile"
              variant="subtle"
              status="secondary"
              size="sm"
            >
              <PencilSimple aria-hidden="true" />
              プロフィールを編集
            </LinkButton>
            {/* PC ではサイドメニューとヘッダーから開けるので、どちらも無い幅だけに出す */}
            <LinkButton
              href="/settings"
              variant="subtle"
              status="secondary"
              size="sm"
              className={styles.profile_appSettingsLink}
            >
              <GearSix aria-hidden="true" />
              アプリ設定
            </LinkButton>
          </div>
        ) : null}
      </div>
    </BrowsePanel>
  );
};
