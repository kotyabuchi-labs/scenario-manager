import { isNil } from 'ramda';

import { createIntegrationAdminClient } from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import { listNotifications } from '@/app/(main)/notifications/adapter';
import { updateBasicInfoAction } from '@/app/(main)/sessions/[id]/actions';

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
  reschedule: `${ACTIONS}#rescheduleSessionAction`,
  playerSlots: `${ACTIONS}#savePlayerSlotsAction`,
  channelTemplate: `${ACTIONS}#updateSessionChannelTemplateAction`,
  channelDeletion: `${ACTIONS}#requestChannelDeletionAction`,
  channelGuilds: `${ACTIONS}#listChannelGuildsAction`,
  botPermissions: `${ACTIONS}#checkBotPermissionsAction`,
  missingMembers: `${ACTIONS}#findMissingMembersAction`,
  channelCreation: `${ACTIONS}#createSessionChannelsAction`,
  channelProgress: `${ACTIONS}#getChannelProgressAction`,
} as const;

const REVIEW_ACTIONS =
  'action:src/app/(main)/sessions/[id]/applications/actions.ts';

/** 参加申請とその承認の Action の、台帳の入口。 */
export const PARTICIPATION_ACTIONS = {
  apply: `${ACTIONS}#applyToSessionAction`,
  cancel: `${ACTIONS}#cancelApplicationAction`,
  withdraw: `${ACTIONS}#withdrawFromSessionAction`,
  add: `${ACTIONS}#addParticipantAction`,
  remove: `${ACTIONS}#removeParticipantAction`,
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

/** 本人の画面と同じ読み出しで、名前で作ったセッションの通知を読む。 */
export const noticesOf = async (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  actor: Exclude<Actor, 'anonymous'>,
) => {
  const { sessionId, as } = sessionReader(fixture, name);
  const { client, identity } = fixture.actors[actor];
  const own = await client
    .from('notifications')
    .select('notification_id')
    .eq('session_id', sessionId);
  if (own.error) throw new Error('通知を読めませんでした。');
  const ids = own.data.map(({ notification_id }) => notification_id);
  const listed = await as(actor, () => listNotifications(identity.appUserId));
  if (!listed.success) throw listed.error;
  return listed.data.filter(({ notification_id }) =>
    ids.includes(notification_id),
  );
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

/** 作成者の画面から、参加上限を変えて保存する。 */
export const saveCapacity = async (
  fixture: ScenarioSearchIntegrationFixture,
  name: string,
  maxParticipantCount: number,
) => {
  const { sessionId, read, as } = sessionReader(fixture, name);
  const { session } = await read();
  const result = await as('creator-only', () =>
    updateBasicInfoAction(sessionId, session.updated_at, {
      ...basicInfoOf(session),
      maxParticipantCount,
    }),
  );
  if (!result.success) throw new Error(result.error.message);
};
