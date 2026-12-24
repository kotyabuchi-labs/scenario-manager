import { SessionPagePanel } from '../sessions/_components/SessionPagePanel';
import { getAllSystems } from '../sessions/adapter';
import { RecruitmentBrowse } from './_components/RecruitmentBrowse';
import { RECRUITMENT_PAGE_HEADING } from './_components/RecruitmentBrowse/recruitmentPageHeading';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';

export const RecruitmentsBrowseRoute = async () => {
  const [systems, viewer] = await Promise.all([
    getAllSystems(),
    getCurrentUserId(),
  ]);
  if (!systems.success) {
    const logger = getAppLogger(['app', 'sessions']);
    logger.error`システム一覧の取得に失敗しました: ${systems.error}`;

    return (
      <SessionPagePanel {...RECRUITMENT_PAGE_HEADING}>
        <p role="alert">システム一覧を取得できませんでした</p>
      </SessionPagePanel>
    );
  }

  // 誰が見ても同じ一覧なので、利用者を確認できなくても表示を続ける。ID は取得結果のキャッシュを分けるだけ
  const userId = viewer.success ? viewer.data : null;
  return <RecruitmentBrowse viewerId={userId} systems={systems.data} />;
};
