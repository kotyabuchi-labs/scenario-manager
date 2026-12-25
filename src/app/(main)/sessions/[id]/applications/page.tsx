import { notFound, redirect } from 'next/navigation';
import { isNil } from 'ramda';

import { isSessionManager } from '../../participantAdapter';
import { ApplicationApprovalContent } from './_components/ApplicationApprovalContent';
import { getApplicationSessionSummary, getApplications } from './adapter';

import { PermissionCheckError } from '@/app/(main)/sessions/_components/PermissionCheckError';
import { resolveSessionDetailReturnTo } from '@/app/(main)/sessions/routeState';
import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { getPageViewerId } from '@/lib/pageViewerId';

export const metadata = {
  title: '参加申請管理',
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ detailReturnTo?: string | string[] }>;
};

export default async function ApplicationsPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const detailReturnTo = resolveSessionDetailReturnTo(
    query?.detailReturnTo,
    id,
  );

  if (!id) {
    notFound();
  }

  // 認証チェック
  const currentUserId = await getPageViewerId();
  if (isNil(currentUserId)) {
    return (
      <LoginRequired
        title={metadata.title}
        message="参加申請を管理するにはログインが必要です"
      />
    );
  }

  // 認可チェック（GM/作成者のみアクセス可能）
  let isManager: boolean;
  try {
    isManager = await isSessionManager(id, currentUserId);
  } catch {
    return <PermissionCheckError />;
  }
  if (!isManager) {
    redirect(detailReturnTo);
  }

  // データ並列取得
  const [applicationsResult, summaryResult] = await Promise.all([
    getApplications(id),
    getApplicationSessionSummary(id),
  ]);

  // 取得の失敗を「見つからない」と区別し、sessions/error.tsx で再試行できるようにする
  if (!applicationsResult.success) throw applicationsResult.error;
  if (!summaryResult.success) throw summaryResult.error;

  return (
    <ApplicationApprovalContent
      sessionId={id}
      summary={summaryResult.data}
      applications={applicationsResult.data}
      backHref={detailReturnTo}
    />
  );
}
