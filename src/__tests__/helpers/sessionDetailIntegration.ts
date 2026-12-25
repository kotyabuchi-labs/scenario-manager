import { isNil } from 'ramda';

import { createIntegrationAdminClient } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import type { SessionBasicInfoValues } from '@/app/(main)/sessions/[id]/schema';
import type { ScenarioSearchIntegrationFixture } from './integrationFixture';
import type { Actor } from './sessionsIntegration';

const ACTIONS = 'action:src/app/(main)/sessions/[id]/actions.ts';

/** セッション詳細の Action の、台帳の入口。 */
export const DETAIL_ACTIONS = {
  info: `${ACTIONS}#updateBasicInfoAction`,
  memo: `${ACTIONS}#updateMemoAction`,
  saveLink: `${ACTIONS}#upsertLinkAction`,
  deleteLink: `${ACTIONS}#deleteLinkAction`,
  sheet: `${ACTIONS}#updateCharacterSheetAction`,
  complete: `${ACTIONS}#completeSessionAction`,
  phase: `${ACTIONS}#updateSessionPhaseAction`,
  cancel: `${ACTIONS}#cancelSessionAction`,
} as const;

const REVIEW_ACTIONS =
  'action:src/app/(main)/sessions/[id]/applications/actions.ts';

/** 参加申請とその承認の Action の、台帳の入口。 */
export const PARTICIPATION_ACTIONS = {
  apply: `${ACTIONS}#applyToSessionAction`,
  cancel: `${ACTIONS}#cancelApplicationAction`,
  withdraw: `${ACTIONS}#withdrawFromSessionAction`,
  approve: `${REVIEW_ACTIONS}#approveApplicationAction`,
  reject: `${REVIEW_ACTIONS}#rejectApplicationAction`,
  rejectAll: `${REVIEW_ACTIONS}#rejectAllApplicationsAction`,
} as const;

/** 名前で作ったセッションの行・参加者・リンクを、RLS と列の権限を通さずに読み直す道具を返す。 */
export const sessionReader = (
  { actors, search, journal }: ScenarioSearchIntegrationFixture,
  name: string,
) => {
  const sessionId = search.sessionIdByName.get(name);
  if (isNil(sessionId))
    throw new Error(`セッション「${name}」を作っていません。`);
  const client = createIntegrationAdminClient();
  const read = async () => {
    const [session, participants, links] = await Promise.all([
      client
        .from('game_sessions')
        .select('*')
        .eq('game_session_id', sessionId)
        .single(),
      client
        .from('session_participants')
        .select('*')
        .eq('session_id', sessionId)
        .order('user_id'),
      client
        .from('session_links')
        .select('*')
        .eq('session_id', sessionId)
        .order('link_id'),
    ]);
    if (isNil(session.data) || isNil(participants.data) || isNil(links.data))
      throw new Error('セッションの読み直しに失敗しました。');
    return {
      session: session.data,
      participants: participants.data,
      links: links.data,
    };
  };
  return {
    sessionId,
    read,
    /** 利用者の cookie で、新しいリクエストとして Action や画面の読み出しを呼ぶ。 */
    as: <T>(actor: Actor, operation: () => Promise<T>) =>
      withIntegrationRequest(actors[actor], journal.ownerTag, operation),
  };
};

type SessionRow = Awaited<
  ReturnType<ReturnType<typeof sessionReader>['read']>
>['session'];

/** 今の行の値のまま保存する、基本情報の入力。募集文だけは、空にできないので決まった文にする。 */
export const basicInfoOf = (session: SessionRow): SessionBasicInfoValues => ({
  sessionName: session.session_name,
  sessionDescription: '初心者歓迎の卓です。',
  maxParticipantCount: session.max_participant_count,
  isBeginnerFriendly: session.is_beginner_friendly,
  visibility: session.visibility,
  scenarioId: session.scenario_id,
});
