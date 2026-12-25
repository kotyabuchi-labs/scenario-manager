import type { FixtureResource } from '../../../e2e/fixtures/fixtureSchema';

/** 台帳の外で増えうる行。操作のたびに作られる通知と、画面から入れた日程。 */
const INCIDENTAL_KINDS = new Set<FixtureResource['kind']>([
  'auth-user',
  'users',
  'notifications',
  'game_schedule_time_blocks',
  'session_availability_time_blocks',
]);

/**
 * 通しの流れの journal を照合する。GM のシナリオとセッションが1件ずつあり、
 * 参加者が GM と承認したプレイヤーの2人だけであること。
 */
export const checkSessionJourneyJournal = (
  input: {
    gm: string | undefined;
    player: string | undefined;
    resources: readonly { resource: FixtureResource }[];
  },
  add: (code: string) => void,
) => {
  const resources = input.resources
    .map(({ resource }) => resource)
    .filter(({ kind }) => !INCIDENTAL_KINDS.has(kind));
  const scenario = resources.find(({ kind }) => kind === 'scenarios');
  const session = resources.find(({ kind }) => kind === 'game_sessions');
  const participants = resources.filter(
    (resource) => resource !== scenario && resource !== session,
  );
  if (
    scenario?.kind !== 'scenarios' ||
    scenario.createdBy !== input.gm ||
    session?.kind !== 'game_sessions' ||
    session.createdBy !== input.gm ||
    participants.length !== 2 ||
    [input.gm, input.player].some(
      (userId) =>
        !participants.some(
          (participant) =>
            participant.kind === 'session_participants' &&
            participant.sessionId === session.id &&
            participant.userId === userId,
        ),
    )
  )
    add('SESSION_JOURNEY_RESOURCES_MISMATCH');
};
