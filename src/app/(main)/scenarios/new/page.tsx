import { isNil } from 'ramda';

import { getAllSystems, getAllTags } from '../adapter';
import { ScenarioForm } from './_components';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'シナリオ登録',
  description: '新しいシナリオを登録します',
};

export default async function ScenarioNewPage() {
  // 認証チェック
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="シナリオを登録するにはログインが必要です"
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

  return <ScenarioForm systems={systems} tags={tags} />;
}
