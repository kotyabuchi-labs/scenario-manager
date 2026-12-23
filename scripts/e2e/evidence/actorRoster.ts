import type {
  FixtureActor,
  FixtureResource,
} from '../../../e2e/fixtures/fixtureSchema';

type UserKind = Exclude<FixtureActor['kind'], 'anonymous'>;

/** 匿名と、決められた種類の利用者が1人ずつそろい、それぞれがjournalの利用者の行を持つかを照合する。 */
export const checkActorRoster = (
  actors: readonly FixtureActor[],
  resources: readonly FixtureResource[],
  userKinds: readonly UserKind[],
  add: (code: string) => void,
) => {
  const rosterKinds = ['anonymous', ...userKinds];
  const users = actors.flatMap((actor) =>
    actor.kind === 'anonymous' ? [] : [actor],
  );
  if (
    actors.length !== rosterKinds.length ||
    rosterKinds.some(
      (kind) => actors.filter((actor) => actor.kind === kind).length !== 1,
    ) ||
    new Set(users.map(({ authUserId }) => authUserId)).size !==
      userKinds.length ||
    new Set(users.map(({ appUserId }) => appUserId)).size !== userKinds.length
  )
    add('ACTOR_ROSTER_INVALID');
  for (const user of users)
    if (
      !resources.some(
        (resource) =>
          resource.kind === 'auth-user' && resource.id === user.authUserId,
      ) ||
      !resources.some(
        (resource) =>
          resource.kind === 'users' &&
          resource.id === user.appUserId &&
          resource.authUserId === user.authUserId,
      )
    )
      add('ACTOR_MAPPING_MISMATCH');
};
