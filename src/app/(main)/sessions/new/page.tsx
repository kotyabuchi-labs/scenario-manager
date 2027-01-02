import { isNil } from 'ramda';

import { getAllSystems } from '../../scenarios/adapter';
import { SessionFormContainer } from './_components/SessionFormContainer';

import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';
import { getAppLogger } from '@/lib/logger';
import { getOwnProfile } from '@/lib/ownProfile';
import { ok } from '@/types/result';

const logger = getAppLogger(['app', 'sessions']);

export const metadata = {
  title: '新規セッション',
  description: '新しいセッションを作成',
};

export default async function NewSessionPage() {
  // 認証チェック
  const profile = await getOwnProfile();
  if (profile.status === 'guest') {
    return (
      <LoginRequired
        title={metadata.title}
        message="セッションを作成するにはログインが必要です"
      />
    );
  }
  if (profile.status === 'unavailable') {
    return <ViewerUnavailablePage title={metadata.title} />;
  }

  const user = profile.status === 'registered' ? profile.user : null;
  const [systemsResult, templatesResult] = await Promise.all([
    getAllSystems(),
    isNil(user) ? ok([]) : getOwnChannelTemplates(user.userId),
  ]);
  if (!systemsResult.success) {
    logger.error`システムの一覧の取得に失敗しました: ${systemsResult.error}`;
    // システムが無いのと取り違えないよう、フォームを出さずに sessions/error.tsx で再試行できるようにする
    throw systemsResult.error;
  }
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
