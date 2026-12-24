import { isNil } from 'ramda';

import { ProfileSettings } from './_components/ProfileSettings';
import { getProfileViewModel } from './viewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';

export const metadata = {
  title: 'プロフィール設定',
  description: 'プロフィールを編集します',
};

export default async function ProfilePage() {
  const profile = await getProfileViewModel();

  if (isNil(profile)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="プロフィールを編集するにはログインが必要です"
      />
    );
  }

  const { user, account } = profile;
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
      account={account}
    />
  );
}
