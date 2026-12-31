import { isNil } from 'ramda';

import { ChannelTemplates } from './_components/ChannelTemplates';
import { loadChannelTemplatesSearchParams } from './searchParams';
import { getChannelTemplatesViewModel } from './viewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { settings_unregisteredTitle } from '@/styles/settingsPage';

import type { SearchParams } from 'nuqs/server';

export const metadata = {
  title: 'チャンネル構成',
  description: 'Discord でセッション用のチャンネルを作るときの構成を編集します',
};

export default async function ChannelTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await loadChannelTemplatesSearchParams(searchParams);
  const view = await getChannelTemplatesViewModel(params);

  if (view.status === 'guest') {
    return (
      <LoginRequired
        title={metadata.title}
        message={
          isNil(params.share)
            ? 'チャンネル構成を編集するにはログインが必要です'
            : '共有されたテンプレートを見るにはログインが必要です'
        }
      />
    );
  }

  // 閉じられない登録のダイアログを共通の外枠が開き、登録を終えるとこのページを取り直す
  if (view.status === 'unregistered') {
    return <h1 className={settings_unregisteredTitle}>{metadata.title}</h1>;
  }

  return (
    <ChannelTemplates
      templates={view.templates}
      selection={view.selection}
      shareLink={view.shareLink}
    />
  );
}
