import { isNil } from 'ramda';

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
 * 参加者が GM と申請したプレイヤーの2人だけであること。
 * 未登録から始めた case では、プレイヤーは画面から登録し直した利用者で、お気に入りも1件ある。
 */
export const checkSessionJourneyJournal = (
  input: {
    gm: string | undefined;
    /** ログインしたプレイヤー。 */
    player: { appUserId: string; authUserId: string } | undefined;
    /** プレイヤーを未登録の状態から始めたか。 */
    isNewcomer: boolean;
    resources: readonly { resource: FixtureResource }[];
  },
  add: (code: string) => void,
) => {
  const resources = input.resources
    .map(({ resource }) => resource)
    .filter(({ kind }) => !INCIDENTAL_KINDS.has(kind));
  const scenario = resources.find(({ kind }) => kind === 'scenarios');
  const session = resources.find(({ kind }) => kind === 'game_sessions');
  const favorite = resources.find(
    ({ kind }) => kind === 'user_scenario_preferences',
  );
  const participants = resources.filter(
    (resource) => ![scenario, session, favorite].includes(resource),
  );
  // 登録し直した利用者は、同じログインのまま別の ID になる
  const registered = input.resources.flatMap(({ resource }) =>
    resource.kind === 'users' &&
    resource.authUserId === input.player?.authUserId &&
    resource.id !== input.player.appUserId
      ? [resource.id]
      : [],
  );
  const playerId = input.isNewcomer ? registered[0] : input.player?.appUserId;
  const hasExpectedFavorite = input.isNewcomer
    ? favorite?.kind === 'user_scenario_preferences' &&
      favorite.userId === playerId &&
      scenario?.kind === 'scenarios' &&
      favorite.scenarioId === scenario.id
    : isNil(favorite);
  if (
    scenario?.kind !== 'scenarios' ||
    scenario.createdBy !== input.gm ||
    session?.kind !== 'game_sessions' ||
    session.createdBy !== input.gm ||
    registered.length !== (input.isNewcomer ? 1 : 0) ||
    !hasExpectedFavorite ||
    participants.length !== 2 ||
    [input.gm, playerId].some(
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
