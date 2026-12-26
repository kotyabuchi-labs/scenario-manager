import { getAllSystems, getAllTags } from '../adapter';
import { ScenarioForm } from './_components';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';
import { getCurrentUserId } from '@/lib/currentUser';

export const metadata = {
  title: 'シナリオ登録',
  description: '新しいシナリオを登録します',
};

export default async function ScenarioNewPage() {
  // 認証チェック
  const viewer = await getCurrentUserId();
  if (!viewer.success && viewer.error.reason === 'unavailable') {
    return <ViewerUnavailablePage title={metadata.title} />;
  }
  if (!viewer.success && viewer.error.reason === 'unauthenticated') {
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
