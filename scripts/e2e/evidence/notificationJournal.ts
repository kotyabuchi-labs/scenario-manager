import { isNil } from 'ramda';

import {
  NOTIFICATION_USER_KINDS,
  notificationBindings,
} from '../notificationIntegrationPolicy';
import { checkActorRoster } from './actorRoster';

import { isDeepStrictEqual } from 'node:util';

import type {
  FixtureActor,
  FixtureResource,
} from '../../../e2e/fixtures/fixtureSchema';
import type { NotificationCaseDefinition } from '../notificationIntegrationPolicy';

type Add = (code: string) => void;

// 通知fixtureのjournalにあってよい資源の種類。ほかの種類は拒否する。
const SESSION_KINDS = new Set<FixtureResource['kind']>([
  'auth-user',
  'users',
  'scenarios',
  'game_sessions',
  'session_participants',
  'game_schedule_time_blocks',
  'session_availability_time_blocks',
  // 操作でトリガーが作る。件数は数えない。
  'notifications',
]);
const FEEDBACK_KINDS = new Set<FixtureResource['kind']>([
  'feedbacks',
  'feedback_votes',
  'feedback_comments',
  'feedback_elements',
]);

/**
 * 通知fixtureのactorとjournalの資源を、caseの定義と照合する。
 * 定義は notificationIntegrationPolicy の表から渡す。テストの申告を期待値に使わない。
 */
export const checkNotificationJournal = (
  input: {
    definition: NotificationCaseDefinition;
    claim: { caseId: string; variant: string };
    actorBindings: readonly { role: string; actor: string }[];
    actors: readonly FixtureActor[];
    resources: readonly { resource: FixtureResource }[];
  },
  add: Add,
) => {
  const { definition } = input;
  const bindings = notificationBindings(definition, input.claim.variant);
  if (isNil(bindings) || !isDeepStrictEqual(input.actorBindings, bindings))
    add('ACTOR_BINDINGS_MISMATCH');

  const users = input.actors.flatMap((actor) =>
    actor.kind === 'anonymous' ? [] : [actor],
  );
  const resources = input.resources.map(({ resource }) => resource);
  checkActorRoster(input.actors, resources, NOTIFICATION_USER_KINDS, add);

  const idOf = (kind: FixtureActor['kind']) =>
    users.find((user) => user.kind === kind)?.appUserId;
  const userIds = new Set<string>(users.map(({ appUserId }) => appUserId));
  const creator = idOf('creator-only');
  const operatesAsCreator = input.actorBindings.some(
    ({ actor }) => actor === 'creator-only',
  );
  const sessions = resources.flatMap((resource) =>
    resource.kind === 'game_sessions' ? [resource] : [],
  );
  const sessionId = sessions[0]?.id;
  const participants = resources.flatMap((resource) =>
    resource.kind === 'session_participants' ? [resource] : [],
  );
  const expectedParticipants = definition.participants.map(idOf);
  if (
    resources.some(
      (resource) =>
        ((resource.kind === 'game_sessions' || resource.kind === 'scenarios') &&
          resource.createdBy !== creator) ||
        (resource.kind === 'feedbacks' && resource.userId !== creator) ||
        ((resource.kind === 'session_participants' ||
          resource.kind === 'game_schedule_time_blocks' ||
          resource.kind === 'session_availability_time_blocks') &&
          resource.sessionId !== sessionId),
    ) ||
    expectedParticipants.some(isNil) ||
    !isDeepStrictEqual(
      participants.map(({ userId }) => userId).sort(),
      [...expectedParticipants].sort(),
    )
  )
    add('SESSION_ACTOR_MISMATCH');

  const count = (kind: FixtureResource['kind']) =>
    resources.filter((resource) => resource.kind === kind).length;
  const feedbacks = resources.flatMap((resource) =>
    resource.kind === 'feedbacks' ? [resource] : [],
  );
  const feedbackId = feedbacks[0]?.id;
  const children = resources.flatMap((resource) =>
    resource.kind === 'feedback_votes' ||
    resource.kind === 'feedback_comments' ||
    resource.kind === 'feedback_elements' ||
    resource.kind === 'feedback_status_history'
      ? [resource]
      : [],
  );
  const voters = children.flatMap((child) =>
    child.kind === 'feedback_votes' ? [child.userId] : [],
  );
  const official = children.filter(
    (child) =>
      child.kind === 'feedback_comments' && child.userId === idOf('moderator'),
  );
  const { feedback } = definition;
  if (
    resources.some(
      ({ kind }) =>
        !SESSION_KINDS.has(kind) &&
        (isNil(feedback) || !FEEDBACK_KINDS.has(kind)) &&
        !(definition.statusHistory && kind === 'feedback_status_history'),
    ) ||
    count('auth-user') !== NOTIFICATION_USER_KINDS.length ||
    count('users') !== NOTIFICATION_USER_KINDS.length ||
    sessions.length !== 1 ||
    count('scenarios') !== (definition.session === 'created' ? 1 : 0) ||
    feedbacks.length !== (isNil(feedback) ? 0 : 1) ||
    children.some((child) => child.feedbackId !== feedbackId) ||
    !isDeepStrictEqual(
      voters,
      feedback?.vote === true ? [idOf('outsider')] : [],
    ) ||
    count('feedback_elements') !== (feedback?.element === true ? 1 : 0) ||
    // Action がサーバーで作ったコメントは数えないので、公式コメントは1件以上を求める。
    (feedback?.officialComment === true && official.length === 0) ||
    // 数えない行も、作った人・受け取った人はこの case の利用者に限る。
    resources.some(
      (resource) =>
        (resource.kind === 'feedback_comments' &&
          !userIds.has(resource.userId)) ||
        (resource.kind === 'game_schedule_time_blocks' &&
          !userIds.has(resource.createdBy)) ||
        (resource.kind === 'session_availability_time_blocks' &&
          !userIds.has(resource.userId)) ||
        (resource.kind === 'notifications' &&
          (!userIds.has(resource.recipientId) ||
            (!isNil(resource.actorId) && !userIds.has(resource.actorId)))) ||
        // 状態を変えるのは運営と、検討中の投稿を直した投稿者だけ。退会で null になる。
        (resource.kind === 'feedback_status_history' &&
          !isNil(resource.changedBy) &&
          resource.changedBy !== idOf('moderator') &&
          !(resource.changedBy === creator && operatesAsCreator)),
    )
  )
    add('FIXTURE_RESOURCES_MISMATCH');
};
