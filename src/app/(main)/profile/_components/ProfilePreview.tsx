'use client';

import { useWatch } from 'react-hook-form';
import { ArrowRight } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Avatar } from '@/components/elements/avatar';
import { DiscordIcon } from '@/components/elements/DiscordIcon';
import { LinkButton } from '@/components/elements/link-button';
import { settings_title } from '@/styles/settingsPage';

import type { Control } from 'react-hook-form';
import type { UserRow } from '@/db/helpers';
import type { ProfileFormValues } from './schema';

type ProfilePreviewProps = {
  /** 保存済みのユーザーID。入力中の値の URL は、保存するまで開けない */
  savedUserName: UserRow['userName'];
  avatar: UserRow['image'];
  /** 画像は Discord のアイコンを写したものなので、連携していれば Discord のマークを重ねる */
  isDiscordLinked: boolean;
  control: Control<ProfileFormValues>;
};

/** 入力中の表示名・ユーザーID・自己紹介を公開プロフィールの形で表示する。 */
export const ProfilePreview = ({
  savedUserName,
  avatar,
  isDiscordLinked,
  control,
}: ProfilePreviewProps) => {
  const [nickname, userName, bio] = useWatch({
    control,
    name: ['nickname', 'userName', 'bio'],
  });
  const displayName = nickname.trim() ? nickname : '表示名';
  const isBioEmpty = !bio.trim();
  const displayBio = isBioEmpty ? '自己紹介はまだありません' : bio;

  return (
    <BrowsePanel layout="list" aria-labelledby="profile-settings-title">
      <div className={styles.preview_body}>
        <h1 id="profile-settings-title" className={settings_title}>
          プロフィール設定
        </h1>
        <h2 className={styles.preview_subtitle}>ほかの人からの見え方</h2>
        <div className={styles.preview_card} data-user-value>
          <div className={styles.preview_avatar}>
            <Avatar
              size="xl"
              src={avatar ?? ''}
              alt={`${displayName}のプロフィール画像`}
              initial={Array.from(nickname.trim())[0] ?? '?'}
            />
            {isDiscordLinked && (
              <span
                role="img"
                aria-label="Discordのアイコン"
                className={styles.preview_avatarSource}
              >
                <DiscordIcon size={18} aria-hidden />
              </span>
            )}
          </div>
          <strong className={styles.preview_name}>{displayName}</strong>
          <span className={styles.preview_handle}>@{userName}</span>
          <p className={styles.preview_bio} data-empty={isBioEmpty}>
            {displayBio}
          </p>
        </div>
        <LinkButton
          href={`/users/@${savedUserName}`}
          variant="subtle"
          status="secondary"
          size="sm"
        >
          公開プロフィールを開く
          <ArrowRight aria-hidden="true" />
        </LinkButton>
      </div>
    </BrowsePanel>
  );
};
