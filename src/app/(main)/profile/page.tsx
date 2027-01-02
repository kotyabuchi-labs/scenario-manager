import { isNil } from 'ramda';

import { ProfileSettings } from './_components/ProfileSettings';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { getOwnProfile } from '@/lib/ownProfile';
import { settings_unregisteredTitle } from '@/styles/settingsPage';

export const metadata = {
  title: 'プロフィール設定',
  description: 'プロフィールを編集します',
};

export default async function ProfilePage() {
  const profile = await getOwnProfile();

  // 取得の失敗の画面を出す
  if (profile.status === 'unavailable') throw profile.error;
  if (profile.status === 'guest') {
    return (
      <LoginRequired
        title={metadata.title}
        message="プロフィールを編集するにはログインが必要です"
      />
    );
  }

  // 閉じられない登録のダイアログを共通の外枠が開き、登録を終えるとこのページを取り直す
  if (profile.status === 'unregistered') {
    return <h1 className={settings_unregisteredTitle}>{metadata.title}</h1>;
  }

  const { user } = profile;
  return (
    <ProfileSettings
      avatar={user.image}
      isDiscordLinked={!isNil(user.discordAccountId)}
      initialValues={{
        nickname: user.nickname,
        userName: user.userName,
        bio: user.bio ?? '',
      }}
    />
  );
}
