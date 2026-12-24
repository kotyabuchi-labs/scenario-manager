import { isNil } from 'ramda';

import { getAllSystems, getAllTags } from '../adapter';
import { ImportPageContent } from './_components';
import { importSearchParamsCache } from './searchParams';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { createClient } from '@/lib/supabase/server';

import type { SearchParams as NuqsSearchParams } from 'nuqs/server';

export const metadata = {
  title: '配布ページから読み込む',
  description: 'BOOTH・TALTO の配布ページからシナリオ情報を読み込みます。',
};

type PageProps = {
  searchParams: Promise<NuqsSearchParams>;
};

export default async function ScenarioImportPage({ searchParams }: PageProps) {
  // URLクエリパラメータをパース
  const { url: initialUrl } = await importSearchParamsCache.parse(searchParams);

  // 認証チェック
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="シナリオを取り込むにはログインが必要です"
      />
    );
  }

  // システムとタグを取得
  const [systemsResult, tagsResult] = await Promise.all([
    getAllSystems(),
    getAllTags(),
  ]);

  if (!systemsResult.success || !tagsResult.success) {
    throw new Error('システムとタグの一覧を取得できませんでした');
  }

  const systems = systemsResult.data;
  const tags = tagsResult.data;

  return (
    <ImportPageContent
      systems={systems}
      tags={tags}
      initialUrl={initialUrl ?? undefined}
    />
  );
}
