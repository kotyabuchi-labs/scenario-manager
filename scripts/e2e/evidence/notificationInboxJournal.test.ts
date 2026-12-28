import { describe, expect, it } from 'vitest';

import { checkNotificationInboxJournal } from './notificationInboxJournal';

import type { FixtureResource } from '../../../e2e/fixtures/fixtureSchema';

const RECIPIENT = '01J00000000000000000000001';
const KEEPER = '01J00000000000000000000002';
const STRANGER = '01J99999999999999999999999';
const SESSION = '01K00000000000000000000001';
const FEEDBACK = '01N00000000000000000000001';

const resources = (): FixtureResource[] => [
  { kind: 'auth-user', id: '00000000-0000-4000-8000-000000000001' },
  {
    kind: 'users',
    id: RECIPIENT,
    authUserId: '00000000-0000-4000-8000-000000000001',
  },
  { kind: 'auth-user', id: '00000000-0000-4000-8000-000000000002' },
  {
    kind: 'users',
    id: KEEPER,
    authUserId: '00000000-0000-4000-8000-000000000002',
  },
  { kind: 'scenarios', id: '01M00000000000000000000001', createdBy: KEEPER },
  { kind: 'game_sessions', id: SESSION, createdBy: KEEPER },
  {
    kind: 'notifications',
    id: '22222222-2222-4222-8222-222222222222',
    recipientId: RECIPIENT,
    actorId: KEEPER,
  },
];

const codes = (list: FixtureResource[]) => {
  const found: string[] = [];
  checkNotificationInboxJournal(
    {
      recipient: RECIPIENT,
      keeper: KEEPER,
      resources: list.map((resource) => ({ resource })),
    },
    (code) => {
      found.push(code);
    },
  );
  return found;
};

describe('通知の受け手のisolated fixtureのjournalの照合', () => {
  it('キーパーのセッションと、受け手あての通知を通す', () => {
    expect(codes(resources())).toEqual([]);
  });

  it('フィードバックの通知の対象にする、受け手の投稿1件を通す', () => {
    expect(
      codes([
        ...resources(),
        { kind: 'feedbacks', id: FEEDBACK, userId: RECIPIENT },
      ]),
    ).toEqual([]);
  });

  it.each([
    [
      'no-notification',
      resources().filter(({ kind }) => kind !== 'notifications'),
    ],
    [
      'notification-to-stranger',
      resources().map((resource) =>
        resource.kind === 'notifications'
          ? { ...resource, recipientId: STRANGER }
          : resource,
      ),
    ],
    [
      'notification-by-stranger',
      resources().map((resource) =>
        resource.kind === 'notifications'
          ? { ...resource, actorId: STRANGER }
          : resource,
      ),
    ],
    [
      'session-by-recipient',
      resources().map((resource) =>
        resource.kind === 'game_sessions'
          ? { ...resource, createdBy: RECIPIENT }
          : resource,
      ),
    ],
    [
      'scenario-by-recipient',
      resources().map((resource) =>
        resource.kind === 'scenarios'
          ? { ...resource, createdBy: RECIPIENT }
          : resource,
      ),
    ],
    [
      'second-session',
      [
        ...resources(),
        {
          kind: 'game_sessions',
          id: '01K00000000000000000000002',
          createdBy: KEEPER,
        },
      ],
    ],
    ['no-scenario', resources().filter(({ kind }) => kind !== 'scenarios')],
    [
      'feedback-by-keeper',
      [...resources(), { kind: 'feedbacks', id: FEEDBACK, userId: KEEPER }],
    ],
    [
      'second-feedback',
      [
        ...resources(),
        { kind: 'feedbacks', id: FEEDBACK, userId: RECIPIENT },
        {
          kind: 'feedbacks',
          id: '01N00000000000000000000002',
          userId: RECIPIENT,
        },
      ],
    ],
    [
      'participant',
      [
        ...resources(),
        { kind: 'session_participants', sessionId: SESSION, userId: RECIPIENT },
      ],
    ],
  ] satisfies [
    string,
    FixtureResource[],
  ][])('%sの資源を拒否する', (_, list) => {
    expect(codes(list)).toEqual(['NOTIFICATION_INBOX_RESOURCES_MISMATCH']);
  });
});
