import { AppSettings } from './_components/AppSettings';
import { getSettingsViewModel } from './viewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { settings_unregisteredTitle } from '@/styles/settingsPage';

export const metadata = {
  title: 'アプリ設定',
  description: '通知とチャンネル構成の設定や、アカウントの確認をします',
};

export default async function SettingsPage() {
  const settings = await getSettingsViewModel();

  if (settings.status === 'guest') {
    return (
      <LoginRequired
        title={metadata.title}
        message="アプリ設定を開くにはログインが必要です"
      />
    );
  }

  // 閉じられない登録のダイアログを共通の外枠が開き、登録を終えるとこのページを取り直す
  if (settings.status === 'unregistered') {
    return <h1 className={settings_unregisteredTitle}>{metadata.title}</h1>;
  }

  const {
    isPushRegistered,
    pushOptOuts,
    discordDmEnabled,
    discordDmOptOuts,
    channelTemplateCount,
    loginMethods,
    account,
  } = settings;
  return (
    <AppSettings
      isPushRegistered={isPushRegistered}
      pushOptOuts={pushOptOuts}
      discordDmEnabled={discordDmEnabled}
      discordDmOptOuts={discordDmOptOuts}
      channelTemplateCount={channelTemplateCount}
      loginMethods={loginMethods}
      account={account}
    />
  );
}
