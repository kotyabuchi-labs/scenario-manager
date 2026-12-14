import { isNil } from 'ramda';

import { getUserByAuthUserId } from '../../profile/adapter';
import { getAllSystems } from '../../scenarios/adapter';
import { SessionFormContainer } from './_components/SessionFormContainer';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: '新規セッション',
  description: '新しいセッションを作成',
};

export default async function NewSessionPage() {
  // 認証チェック
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isNil(authUser)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="セッションを作成するにはログインが必要です"
      />
    );
  }

  const [userResult, systemsResult] = await Promise.all([
    getUserByAuthUserId(authUser.id),
    getAllSystems(),
  ]);
  const user = userResult.success ? userResult.data : null;
  const systems = systemsResult.success
    ? systemsResult.data.map((s) => ({ systemId: s.systemId, name: s.name }))
    : [];

  return (
    <SessionFormContainer
      systems={systems}
      currentUserId={user?.userId}
      creatorName={user?.nickname?.trim() || user?.userName || ''}
    />
  );
}
