import { describe, expect, test } from 'vitest';

import {
  getChannelProgressAction,
  requestChannelDeletionAction,
} from '../actions';
import { loadSessionDetailView } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { createIntegrationAdminClient } from '@/__tests__/helpers/integrationFixture';
import { withCreatedChannels } from '@/__tests__/helpers/sessionChannelsIntegration';
import {
  DETAIL_ACTIONS,
  sessionReader,
} from '@/__tests__/helpers/sessionDetailIntegration';
import {
  KEEPER,
  PLAYER,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { ok } from '@/types/result';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';

const REQUEST = 'rpc:request_session_channel_deletion';
/** Bot のコマンドが使う、頼んだ人を渡す関数 */
const WRITE = 'rpc:write_session_channel_deletion';
const NAME = '卓';
const CATEGORY = '200000000000000001';
const INSUFFICIENT_PRIVILEGE = '42501';
const NOT_FOUND = 'PT404';
const CONFLICT = 'PT409';
const DONE = { success: true, data: undefined };
const RECORD = {
  category_id: CATEGORY,
  channels: [
    { key: 'main', id: '400000000000000001' },
    { key: 'secret', id: '400000000000000002' },
  ],
};

/** 削除の依頼と、その記録の読み直しを、利用者の種類で書けるようにする。 */
const deletionTools = (fixture: ScenarioSearchIntegrationFixture) => {
  const { actors } = fixture;
  const { sessionId, as } = sessionReader(fixture, NAME);
  const admin = createIntegrationAdminClient();
  return {
    sessionId,
    admin,
    request: (actor: Actor) =>
      as(actor, () => requestChannelDeletionAction(sessionId)),
    /** 画面が、終わったかを確かめるときに読むもの */
    progressFor: (actor: Actor) =>
      as(actor, () => getChannelProgressAction(sessionId)),
    /** 画面を開いたときに出るもの */
    openedBy: async (actor: Actor) => {
      const view = await as(actor, () => loadSessionDetailView(sessionId));
      if (!view.success) throw view.error;
      return view.data.channelTemplate;
    },
    /** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
    requestDirectly: (actor: Actor) =>
      actors[actor].client.rpc('request_session_channel_deletion', {
        p_session_id: sessionId,
      }),
    /** Bot のコマンドが、頼んだ人を渡して呼ぶ関数 */
    requestAsBot: (person: Exclude<Actor, 'anonymous'>, categoryId: string) =>
      admin.rpc('write_session_channel_deletion', {
        p_session_id: sessionId,
        p_user_id: actors[person].identity.appUserId,
        p_category_id: categoryId,
      }),
    record: async () => {
      const { data, error } = await admin
        .from('session_discord_channels')
        .select('*')
        .eq('session_id', sessionId)
        .single();
      expect(error).toBeNull();
      return data;
    },
    shownTo: async (actor: Actor) => {
      const { data, error } = await actors[actor].client
        .rpc('get_session_channel_template', { p_session_id: sessionId })
        .maybeSingle();
      expect(error).toBeNull();
      return data;
    },
  };
};

const withSession = (
  context: Parameters<typeof withSessions>[0],
  actor: Actor,
  operation: Parameters<typeof withSessions>[3],
) =>
  withSessions(
    context,
    actor,
    [{ session_name: NAME, participants: [KEEPER, PLAYER] }],
    operation,
  );

describe.sequential('セッションのチャンネルの削除の依頼', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が頼むと削除中になり、頼み直しても最初の依頼のまま残る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-channel-deletion-request',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSession(context, variant, async (fixture, evidence) => {
          const {
            admin,
            sessionId,
            request,
            progressFor,
            openedBy,
            record,
            shownTo,
          } = deletionTools(fixture);
          await withCreatedChannels(
            admin,
            sessionId,
            async () => {
              const before = await record();
              expect(await shownTo(variant)).toMatchObject({
                is_created: true,
                channel_count: 2,
                is_deleting: false,
                is_deletion_failed: true,
              });

              expect(await progressFor(variant)).toEqual(ok('created'));
              expect(await request(variant)).toEqual(DONE);
              const requested = await record();
              // 前にあきらめた印だけが消え、消すチャンネルの記録は変わらない
              expect(requested).toEqual({
                ...before,
                deletion_requested_at: expect.any(String),
                deletion_failed_at: null,
              });
              expect(await shownTo(variant)).toMatchObject({
                is_created: true,
                channel_count: 2,
                is_deleting: true,
                is_deletion_failed: false,
              });
              // 開き直しても、削除中のまま出る
              expect(await progressFor(variant)).toEqual(ok('deleting'));
              expect(await openedBy(variant)).toMatchObject({
                status: 'created',
                channelCount: 2,
                isDeleting: true,
              });

              expect(await request(variant)).toEqual(DONE);
              expect(await record()).toEqual(requested);
            },
            { ...RECORD, deletion_failed_at: '2026-01-01T00:00:00Z' },
          );
          completeIntegrationCheck(evidence, REQUEST, 'persist');
          completeIntegrationCheck(evidence, REQUEST, 'authorization');
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelDeletion,
            'persist',
          );
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelDeletion,
            'authorization',
          );
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelProgress,
            'response',
          );
        });
      },
    );

  for (const variant of ['anonymous', 'confirmed-player', 'outsider'] as const)
    test(
      `主催者でない人は、DB を直接呼んでも削除を頼めない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-channel-deletion-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withSession(context, variant, async (fixture, evidence) => {
          const { actors } = fixture;
          const {
            admin,
            sessionId,
            request,
            requestDirectly,
            requestAsBot,
            progressFor,
            record,
          } = deletionTools(fixture);
          await withCreatedChannels(
            admin,
            sessionId,
            async () => {
              const before = await record();
              expect(await request(variant)).toMatchObject({
                success: false,
                error:
                  variant === 'anonymous'
                    ? { reason: 'unauthenticated' }
                    : { message: 'この操作を行う権限がありません' },
              });
              expect((await requestDirectly(variant)).error?.code).toBe(
                INSUFFICIENT_PRIVILEGE,
              );
              if (variant !== 'anonymous')
                expect(
                  (await requestAsBot(variant, CATEGORY)).error?.code,
                ).toBe(INSUFFICIENT_PRIVILEGE);
              // 主催者でも、表には直接書き込めず、頼んだ人を渡せる内側の関数も呼べない
              for (const actor of [variant, 'keeper-only'] as const) {
                const { client } = actors[actor];
                const table = () => client.from('session_discord_channels');
                const writes = await Promise.all([
                  table()
                    .update({ deletion_requested_at: new Date().toISOString() })
                    .eq('session_id', sessionId)
                    .select('session_id'),
                  table()
                    .delete()
                    .eq('session_id', sessionId)
                    .select('session_id'),
                ]);
                // 行が見えないので、拒否ではなく0行の書き込みになる
                expect(
                  writes.map(({ data }) => data),
                  actor,
                ).toEqual([[], []]);
                const inner = await client.rpc(
                  'write_session_channel_deletion',
                  {
                    p_session_id: sessionId,
                    p_user_id: actors['keeper-only'].identity.appUserId,
                    p_category_id: CATEGORY,
                  },
                );
                expect(inner.error?.code, actor).toBe(INSUFFICIENT_PRIVILEGE);
              }
              expect(await record()).toEqual(before);

              // 削除中であることも、主催者でない人には知らせない
              await requestAsBot('keeper-only', CATEGORY);
              expect(await progressFor('keeper-only')).toEqual(ok('deleting'));
              expect(await progressFor(variant)).toEqual(
                variant === 'anonymous'
                  ? expect.objectContaining({ success: false })
                  : ok('none'),
              );
            },
            RECORD,
          );
          completeIntegrationCheck(evidence, REQUEST, 'authorization');
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelDeletion,
            'authorization',
          );
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelProgress,
            'authorization',
          );
          completeIntegrationCheck(evidence, REQUEST, 'rls');
          completeIntegrationCheck(evidence, WRITE, 'authorization');
          completeIntegrationCheck(evidence, WRITE, 'rls');
        });
      },
    );

  test(
    '作成済みでないチャンネルと、確認のあとに作り直されたチャンネルは、削除の対象にならない',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-deletion-unavailable',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSession(context, 'creator-only', async (fixture, evidence) => {
        const {
          admin,
          sessionId,
          request,
          requestDirectly,
          requestAsBot,
          record,
        } = deletionTools(fixture);
        // ほかの主催者が先に消し終えていたときと同じ状態。画面からの依頼は成功として扱う
        expect((await requestDirectly('creator-only')).error?.code).toBe(
          NOT_FOUND,
        );
        expect((await requestAsBot('creator-only', CATEGORY)).error?.code).toBe(
          NOT_FOUND,
        );
        expect(await request('creator-only')).toEqual(DONE);

        await withCreatedChannels(
          admin,
          sessionId,
          async () => {
            const creating = await record();
            expect(
              (await requestAsBot('creator-only', CATEGORY)).error?.code,
            ).toBe(NOT_FOUND);
            expect((await requestDirectly('creator-only')).error?.code).toBe(
              NOT_FOUND,
            );
            expect(await record()).toEqual(creating);
          },
          { ...RECORD, is_ready: false },
        );

        await withCreatedChannels(
          admin,
          sessionId,
          async () => {
            const recreated = await record();
            const stale = await requestAsBot(
              'creator-only',
              '200000000000000009',
            );
            expect(stale.error?.code).toBe(CONFLICT);
            expect(await record()).toEqual(recreated);

            const current = await requestAsBot('creator-only', CATEGORY);
            expect(current.error).toBeNull();
            const requested = await record();
            expect(requested?.deletion_requested_at).not.toBeNull();
            // 頼み直しても、最初に頼んだ時刻のまま残る
            const again = await requestAsBot('creator-only', CATEGORY);
            expect(again.error).toBeNull();
            expect(await record()).toEqual(requested);
          },
          RECORD,
        );
        completeIntegrationCheck(evidence, REQUEST, 'validation');
        completeIntegrationCheck(
          evidence,
          DETAIL_ACTIONS.channelDeletion,
          'validation',
        );
        completeIntegrationCheck(evidence, WRITE, 'validation');
        completeIntegrationCheck(evidence, WRITE, 'persist');
      });
    },
  );
});
