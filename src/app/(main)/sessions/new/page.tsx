import { getAllSystems } from '../../scenarios/adapter';
import { SessionFormContainer } from './_components/SessionFormContainer';

import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';
import { getCurrentUser } from '@/db/currentUser';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { ok } from '@/types/result';

const logger = getAppLogger(['app', 'sessions']);

export const metadata = {
  title: '新規セッション',
  description: '新しいセッションを作成',
};

export default async function NewSessionPage() {
  // 認証チェック
  const viewer = await getCurrentUserId();
  if (!viewer.success && viewer.error.reason === 'unauthenticated') {
    return (
      <LoginRequired
        title={metadata.title}
        message="セッションを作成するにはログインが必要です"
      />
    );
  }

  const [userResult, systemsResult, templatesResult] = await Promise.all([
    getCurrentUser(),
    getAllSystems(),
    viewer.success ? getOwnChannelTemplates(viewer.data) : ok([]),
  ]);
  if (!userResult.success) {
    logger.error`作成者の情報の取得に失敗しました: ${userResult.error}`;
  }
  const isViewerUnavailable =
    !viewer.success && viewer.error.reason === 'unavailable';
  if (isViewerUnavailable || !userResult.success) {
    return <ViewerUnavailablePage title={metadata.title} />;
  }
  if (!systemsResult.success) {
    logger.error`システムの一覧の取得に失敗しました: ${systemsResult.error}`;
    // システムが無いのと取り違えないよう、フォームを出さずに sessions/error.tsx で再試行できるようにする
    throw systemsResult.error;
  }
  const user = userResult.data;
  const systems = systemsResult.data.map((s) => ({
    systemId: s.systemId,
    name: s.name,
  }));

  return (
    <SessionFormContainer
      systems={systems}
      currentUserId={user?.userId}
      creatorName={user?.nickname?.trim() || user?.userName || ''}
      ownTemplates={templatesResult.success ? templatesResult.data : null}
    />
  );
}
