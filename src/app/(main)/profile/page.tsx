import { ProfileSettings } from './_components/ProfileSettings';
import * as styles from './styles';
import { getProfileViewModel } from './viewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';

export const metadata = {
  title: 'プロフィール設定',
  description: 'プロフィールを編集します',
};

export default async function ProfilePage() {
  const profile = await getProfileViewModel();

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
    return <h1 className={styles.unregisteredTitle}>{metadata.title}</h1>;
  }

  const { user, account, channelTemplateCount } = profile;
  return (
    <ProfileSettings
      userId={user.userId}
      avatar={user.image}
      initialValues={{
        nickname: user.nickname,
        userName: user.userName,
        bio: user.bio ?? '',
      }}
      discordDmEnabled={user.discordDmEnabled}
      channelTemplateCount={channelTemplateCount}
      account={account}
    />
  );
}
