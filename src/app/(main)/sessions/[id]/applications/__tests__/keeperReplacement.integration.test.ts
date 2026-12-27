import { describe, expect, test } from 'vitest';

import { approveApplicationAction, rejectApplicationAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  PARTICIPATION_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  PLAYER,
  participant,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { listNotifications } from '@/app/(main)/notifications/adapter';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const NAME = '卓';
const NO_PERMISSION = {
  success: false,
  error: { message: 'この操作を行う権限がありません' },
};
const KEEPER_APPLICANT = participant('outsider', 'KEEPER', 'PENDING');

/** 本人の JWT で、このセッションの通知の種類を読む。 */
const noticesOf = async (
  { actors }: ScenarioSearchIntegrationFixture,
  sessionId: string,
  actor: Actor,
) => {
  const { data, error } = await actors[actor].client
    .from('notifications')
    .select('type')
    .eq('session_id', sessionId);
  if (error) throw new Error('通知を読めませんでした。');
  return data.map(({ type }) => type);
};

describe.sequential('GM の枠の申請の承認', () => {
  test(
    'GM の決まっていないセッションで承認すると、申請者が GM になり、ほかの申請を承認できる',
    {
      meta: {
        ledger: {
          caseId: 'session-keeper-approval',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            keeper: null,
            participants: [
              KEEPER_APPLICANT,
              participant('confirmed-player', 'PLAYER', 'PENDING'),
            ],
          },
          {
            session_name: '同時に承認',
            keeper: null,
            participants: [
              KEEPER_APPLICANT,
              participant('confirmed-player', 'KEEPER', 'PENDING'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const newKeeperId = fixture.actors.outsider.identity.appUserId;
          const playerId =
            fixture.actors['confirmed-player'].identity.appUserId;
          expect((await read()).session.keeper_id).toBeNull();
          expect(
            await as('outsider', () =>
              approveApplicationAction(sessionId, playerId, 'PLAYER'),
            ),
          ).toMatchObject(NO_PERMISSION);

          expect(
            await as('creator-only', () =>
              approveApplicationAction(sessionId, newKeeperId, 'KEEPER'),
            ),
          ).toMatchObject({ success: true });

          expect((await read()).session.keeper_id).toBe(newKeeperId);
          expect(
            await as('outsider', () =>
              approveApplicationAction(sessionId, playerId, 'PLAYER'),
            ),
          ).toMatchObject({ success: true });

          // 2件を同時に承認しても、GM は後から承認した1人だけになる。
          const both = sessionReader(fixture, '同時に承認');
          const results = await both.as('creator-only', () =>
            Promise.all(
              [newKeeperId, playerId].map((id) =>
                approveApplicationAction(both.sessionId, id, 'KEEPER'),
              ),
            ),
          );
          expect(results.map(({ success }) => success)).toEqual([true, true]);
          const { session, participants } = await both.read();
          expect(
            participants
              .filter(
                ({ participant_status }) => participant_status === 'CONFIRMED',
              )
              .map(({ user_id }) => user_id),
          ).toEqual([session.keeper_id]);
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'persist',
          );
        },
      );
    },
  );

  for (const { variant, notices } of [
    { variant: 'creator-only', notices: ['KEEPER_REPLACED'] },
    // 自分で承認した交代は、自分の操作なので通知しない。
    { variant: 'keeper-only', notices: [] },
  ] as const)
    test(
      `GM のいるセッションで承認すると、GM が入れ替わり、前の GM は参加から外れて主催者の操作ができなくなる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-keeper-replaced',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [
            {
              session_name: NAME,
              visibility: 'FOLLOWERS_ONLY',
              participants: [
                participant('keeper-only', 'KEEPER'),
                KEEPER_APPLICANT,
                PLAYER,
                participant('creator-only', 'PLAYER', 'PENDING'),
              ],
            },
          ],
          async (fixture, evidence) => {
            const { actors } = fixture;
            const { sessionId, read, as } = sessionReader(fixture, NAME);
            const newKeeperId = actors.outsider.identity.appUserId;
            const oldKeeperId = actors['keeper-only'].identity.appUserId;
            const pendingId = actors['creator-only'].identity.appUserId;
            const initial = await read();
            expect(initial.session.keeper_id).toBe(oldKeeperId);

            expect(
              await as(variant, () =>
                approveApplicationAction(sessionId, newKeeperId, 'KEEPER'),
              ),
            ).toMatchObject({ success: true });

            const replaced = await read();
            expect(replaced).toEqual({
              ...initial,
              session: {
                ...initial.session,
                keeper_id: newKeeperId,
                organizer_id: newKeeperId,
                manager_ids: [newKeeperId, pendingId],
                updated_at: expect.any(String),
              },
              participants: initial.participants.map((row) => {
                if (row.user_id === newKeeperId)
                  return {
                    ...row,
                    participant_status: 'CONFIRMED',
                    approved_at: expect.any(String),
                  };
                return row.user_id === oldKeeperId
                  ? { ...row, participant_status: 'WITHDRAWN' }
                  : row;
              }),
            });
            expect(await noticesOf(fixture, sessionId, 'keeper-only')).toEqual(
              notices,
            );
            // 本人の辞退ではないので、作成者と新しい GM に辞退の通知は届かない。
            expect(await noticesOf(fixture, sessionId, 'creator-only')).toEqual(
              [],
            );
            expect(await noticesOf(fixture, sessionId, 'outsider')).toEqual([
              'SCHEDULE_REQUESTED_ON_APPROVAL',
            ]);

            // 外れた人はセッションを読めないが、本人あての通知には名前が付く。
            const replacedNotices = await as('keeper-only', () =>
              listNotifications(oldKeeperId),
            );
            expect(replacedNotices).toMatchObject({
              success: true,
              data: notices.map(() => ({
                session: null,
                left_session_name: NAME,
              })),
            });
            const newKeeperNotices = await as('outsider', () =>
              listNotifications(newKeeperId),
            );
            expect(newKeeperNotices).toMatchObject({
              success: true,
              data: [
                { session: { session_name: NAME }, left_session_name: null },
              ],
            });

            for (const operation of [
              () => approveApplicationAction(sessionId, pendingId, 'PLAYER'),
              () => rejectApplicationAction(sessionId, pendingId),
            ])
              expect(await as('keeper-only', operation)).toMatchObject(
                NO_PERMISSION,
              );
            expect(await read()).toEqual(replaced);
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.approve,
              'persist',
            );
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.approve,
              'authorization',
            );
            completeIntegrationCheck(
              evidence,
              PARTICIPATION_ACTIONS.reject,
              'authorization',
            );
          },
        );
      },
    );

  test(
    '作成者が前の GM なら、参加から外れても、ほかの申請を承認できる',
    {
      meta: {
        ledger: {
          caseId: 'session-keeper-replaced-creator',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: NAME,
            keeper: 'creator-only',
            participants: [
              participant('creator-only', 'KEEPER'),
              // 入れ替わるのはセッションの GM だけなので、もう1人の GM は残る
              participant('keeper-only', 'KEEPER'),
              KEEPER_APPLICANT,
              participant('confirmed-player', 'PLAYER', 'PENDING'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { actors } = fixture;
          const { sessionId, read, as } = sessionReader(fixture, NAME);
          const creatorId = actors['creator-only'].identity.appUserId;
          for (const [actor, type] of [
            ['outsider', 'KEEPER'],
            ['confirmed-player', 'PLAYER'],
          ] as const)
            expect(
              await as('creator-only', () =>
                approveApplicationAction(
                  sessionId,
                  actors[actor].identity.appUserId,
                  type,
                ),
              ),
              actor,
            ).toMatchObject({ success: true });
          const { session, participants } = await read();
          expect(session.keeper_id).toBe(actors.outsider.identity.appUserId);
          expect(
            participants.map(({ user_id, participant_status }) => ({
              isCreator: user_id === creatorId,
              participant_status,
            })),
          ).toEqual(
            expect.arrayContaining([
              { isCreator: true, participant_status: 'WITHDRAWN' },
              { isCreator: false, participant_status: 'CONFIRMED' },
              { isCreator: false, participant_status: 'CONFIRMED' },
              { isCreator: false, participant_status: 'CONFIRMED' },
            ]),
          );
          completeIntegrationCheck(
            evidence,
            PARTICIPATION_ACTIONS.approve,
            'persist',
          );
        },
      );
    },
  );
});
