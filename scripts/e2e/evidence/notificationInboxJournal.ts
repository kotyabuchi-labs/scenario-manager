import type { FixtureResource } from '../../../e2e/fixtures/fixtureSchema';

// 通知の受け手の fixture の journal にあってよい資源の種類。参加者の行はトリガーで通知が増えるので作らない。
const INBOX_KINDS = new Set<FixtureResource['kind']>([
  'auth-user',
  'users',
  'scenarios',
  'game_sessions',
  'notifications',
]);

/**
 * 通知の受け手の isolated の fixture の journal を照合する。
 * キーパーのシナリオとセッションが1つずつあり、通知は1件以上で、どれも受け手あてにキーパーが作ったものであること。
 */
export const checkNotificationInboxJournal = (
  input: {
    recipient: string;
    keeper: string;
    resources: readonly { resource: FixtureResource }[];
  },
  add: (code: string) => void,
) => {
  const resources = input.resources.map(({ resource }) => resource);
  const of = <Kind extends FixtureResource['kind']>(kind: Kind) =>
    resources.filter(
      (resource): resource is Extract<FixtureResource, { kind: Kind }> =>
        resource.kind === kind,
    );
  const scenarios = of('scenarios');
  const sessions = of('game_sessions');
  const notifications = of('notifications');
  if (
    resources.some(({ kind }) => !INBOX_KINDS.has(kind)) ||
    scenarios.length !== 1 ||
    sessions.length !== 1 ||
    [...scenarios, ...sessions].some(
      ({ createdBy }) => createdBy !== input.keeper,
    ) ||
    notifications.length === 0 ||
    notifications.some(
      ({ recipientId, actorId }) =>
        recipientId !== input.recipient || actorId !== input.keeper,
    )
  )
    add('NOTIFICATION_INBOX_RESOURCES_MISMATCH');
};
