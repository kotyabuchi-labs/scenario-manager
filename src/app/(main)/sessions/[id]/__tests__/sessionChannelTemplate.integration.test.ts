import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  getChannelProgressAction,
  updateSessionChannelTemplateAction,
} from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';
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
import { createSessionAction } from '@/app/(main)/sessions/new/actions';
import { sessionFormSchema } from '@/app/(main)/sessions/new/schema';
import { deleteChannelTemplateAction } from '@/app/(main)/settings/channel-templates/actions';
import { countTemplateSessions } from '@/app/(main)/settings/channel-templates/adapter';
import { ok } from '@/types/result';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { Database } from '@/db/types';

const ACTION = DETAIL_ACTIONS.channelTemplate;
const SET = 'rpc:set_session_channel_template';
const GET = 'rpc:get_session_channel_template';
const COUNT = 'rpc:count_channel_template_sessions';
const NAME = '卓';
const NO_PERMISSION = 'この操作を行う権限がありません';
const MISSING = '選んだテンプレートが見つかりません。別の構成を選んでください';
const CREATED = 'チャンネルが作成済みのため、構成を変更できません';
const INSUFFICIENT_PRIVILEGE = '42501';
const NOT_FOUND = 'PT404';
const CONFLICT = 'PT409';
const STANDARD = {
  templateId: 'standard',
  name: '標準',
  ownerName: null,
  unlinkedUserIds: [],
  isCreating: false,
  created: null,
};
const SAVED = { success: true, data: undefined };

type Person = Exclude<Actor, 'anonymous'>;

/** 構成の読み書きを、利用者の種類で書けるようにする。 */
const templateTools = (fixture: ScenarioSearchIntegrationFixture) => {
  const { actors } = fixture;
  const { sessionId, as } = sessionReader(fixture, NAME);
  const admin = createIntegrationAdminClient();
  return {
    sessionId,
    as,
    admin,
    /** その人のテンプレートを作り、ID を返す */
    templateOf: async (person: Person, name: string) => {
      const templateId = ulid();
      const { error } = await admin.from('discord_channel_templates').insert({
        template_id: templateId,
        owner_user_id: actors[person].identity.appUserId,
        name,
        channels: [
          {
            name: '秘密の構成',
            kind: 'text',
            isPerPlayer: false,
            playerAccess: 'write',
            spectatorAccess: 'hidden',
            target: 'all',
            slots: [],
          },
        ],
      });
      expect(error).toBeNull();
      return templateId;
    },
    choose: (actor: Actor, templateId: string) =>
      as(actor, () =>
        updateSessionChannelTemplateAction(sessionId, templateId),
      ),
    /** 画面を通さずに、本人の JWT で DB の関数を直接呼ぶ。 */
    chooseDirectly: (actor: Actor, templateId: string) =>
      actors[actor].client.rpc('set_session_channel_template', {
        p_session_id: sessionId,
        p_template: templateId,
      }),
    shownTo: async (actor: Actor) => {
      const result = await as(actor, () =>
        getSessionChannelTemplate(sessionId),
      );
      if (!result.success) throw result.error;
      return result.data;
    },
    /** 詳細を開き直したときに画面へ渡るもの */
    reopen: async (actor: Actor) => {
      const result = await as(actor, () => loadSessionDetailView(sessionId));
      if (!result.success) throw result.error;
      return result.data.channelTemplate;
    },
  };
};

/** fixture の後始末は、記録に無い行が残る利用者とセッションを消さないので、先に消す。 */
const withTemplates = (
  context: Parameters<typeof withSessions>[0],
  actor: Actor,
  operation: Parameters<typeof withSessions>[3],
) =>
  withSessions(
    context,
    actor,
    [{ session_name: NAME, participants: [KEEPER, PLAYER] }],
    async (fixture, evidence) => {
      const { admin, sessionId } = templateTools(fixture);
      try {
        await operation(fixture, evidence);
      } finally {
        const owners = (
          ['creator-only', 'keeper-only', 'outsider'] as const
        ).map((person) => fixture.actors[person].identity.appUserId);
        const removed = await Promise.all([
          admin
            .from('session_channel_templates')
            .delete()
            .eq('session_id', sessionId),
          admin
            .from('discord_channel_templates')
            .delete()
            .in('owner_user_id', owners),
        ]);
        expect(removed.map(({ error }) => error)).toEqual([null, null]);
      }
    },
  );

describe.sequential('セッションのチャンネル構成の変更', () => {
  for (const variant of ['creator-only', 'keeper-only'] as const)
    test(
      `主催者が選んだ構成が残り、標準に戻せる（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-channel-template-save',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withTemplates(context, variant, async (fixture, evidence) => {
          const { templateOf, choose, shownTo, reopen } =
            templateTools(fixture);
          const own = await templateOf(variant, 'いつもの卓');
          expect(await shownTo(variant)).toEqual(STANDARD);
          expect(await reopen(variant)).toMatchObject({
            status: 'selectable',
            templateId: 'standard',
          });

          expect(await choose(variant, own)).toEqual(SAVED);
          expect(await shownTo(variant)).toEqual({
            templateId: own,
            name: 'いつもの卓',
            ownerName: null,
            unlinkedUserIds: [],
            isCreating: false,
            created: null,
          });
          expect(await reopen(variant)).toMatchObject({
            status: 'selectable',
            templateId: own,
            ownTemplates: [{ templateId: own, name: 'いつもの卓' }],
            othersTemplate: undefined,
          });
          expect(await choose(variant, 'text_only')).toEqual(SAVED);
          expect(await shownTo(variant)).toEqual({
            ...STANDARD,
            templateId: 'text_only',
            name: 'テキストのみ',
          });
          expect(await choose(variant, 'standard')).toEqual(SAVED);
          expect(await shownTo(variant)).toEqual(STANDARD);
          for (const aspect of ['persist', 'authorization'] as const) {
            completeIntegrationCheck(evidence, ACTION, aspect);
            completeIntegrationCheck(evidence, SET, aspect);
          }
        });
      },
    );

  for (const { variant, message } of [
    { variant: 'anonymous', message: 'ログインが必要です' },
    { variant: 'confirmed-player', message: NO_PERMISSION },
    { variant: 'outsider', message: NO_PERMISSION },
  ] as const)
    test(
      `主催者でない人は、画面からも DB を直接呼んでも構成を変えられない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-channel-template-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withTemplates(context, variant, async (fixture, evidence) => {
          const { sessionId, choose, chooseDirectly, shownTo } =
            templateTools(fixture);
          expect(await choose('keeper-only', 'simple')).toEqual(SAVED);
          const before = await shownTo('keeper-only');

          expect(await choose(variant, 'text_only')).toMatchObject({
            success: false,
            error: { message },
          });
          for (const templateId of ['text_only', 'standard'])
            expect(
              (await chooseDirectly(variant, templateId)).error?.code,
            ).toBe(INSUFFICIENT_PRIVILEGE);
          // 関数を通さない書き込みと、主催者かを確かめない内側の関数は、主催者にも権限が無い
          for (const actor of [variant, 'keeper-only'] as const) {
            const { client } = fixture.actors[actor];
            const own = { session_id: sessionId };
            const table = () => client.from('session_channel_templates');
            const results = await Promise.all([
              table().insert({ ...own, preset_id: 'text_only' }),
              table().update({ preset_id: 'text_only' }).match(own),
              table().delete().match(own),
              client.rpc('write_session_channel_template', {
                p_session_id: sessionId,
                p_user_id: fixture.actors['keeper-only'].identity.appUserId,
                p_template: 'text_only',
              }),
            ]);
            expect(
              results.map(({ error }) => error?.code),
              actor,
            ).toEqual(results.map(() => INSUFFICIENT_PRIVILEGE));
          }
          expect(await shownTo('keeper-only')).toEqual(before);
          completeIntegrationCheck(evidence, ACTION, 'authorization');
          completeIntegrationCheck(evidence, SET, 'authorization');
          completeIntegrationCheck(evidence, SET, 'rls');
        });
      },
    );

  test(
    'ほかの人のテンプレートは、消えたテンプレートと同じ扱いで選べず、構成は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-own-only',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'keeper-only', async (fixture, evidence) => {
        const { templateOf, choose, chooseDirectly, shownTo } =
          templateTools(fixture);
        expect(await choose('keeper-only', 'simple')).toEqual(SAVED);
        const before = await shownTo('keeper-only');

        // 同じセッションの主催者のテンプレートも、その本人しか選べない
        for (const templateId of [
          await templateOf('creator-only', '作成者の構成'),
          await templateOf('outsider', '部外者の構成'),
          ulid(),
        ]) {
          expect(await choose('keeper-only', templateId)).toEqual({
            success: false,
            error: { message: MISSING },
          });
          expect(
            (await chooseDirectly('keeper-only', templateId)).error?.code,
          ).toBe(NOT_FOUND);
        }
        expect(await shownTo('keeper-only')).toEqual(before);
        for (const target of [ACTION, SET])
          for (const aspect of ['authorization', 'validation'] as const)
            completeIntegrationCheck(evidence, target, aspect);
      });
    },
  );
});

describe.sequential('セッションに選ばれているチャンネル構成', () => {
  test(
    '選ばれている構成は主催者にだけ返り、ほかの主催者には名前と作った人だけが返って、中身は返らない',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-read',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'keeper-only', async (fixture, evidence) => {
        const { admin, sessionId, templateOf, choose, shownTo } =
          templateTools(fixture);
        const { actors } = fixture;
        const templateId = await templateOf('creator-only', '作成者の構成');
        expect(await choose('creator-only', templateId)).toEqual(SAVED);

        const creator = await admin
          .from('users')
          .select('nickname')
          .eq('user_id', actors['creator-only'].identity.appUserId)
          .single();
        const unlinkedId = actors['confirmed-player'].identity.appUserId;
        const unlinking = await admin
          .from('users')
          .update({ discord_account_id: null })
          .eq('user_id', unlinkedId);
        expect(unlinking.error).toBeNull();
        const shown = {
          templateId,
          name: '作成者の構成',
          unlinkedUserIds: [unlinkedId],
          isCreating: false,
          created: null,
        };
        expect(await shownTo('creator-only')).toEqual({
          ...shown,
          ownerName: null,
        });
        expect(await shownTo('keeper-only')).toEqual({
          ...shown,
          ownerName: creator.data?.nickname,
        });
        for (const actor of ['confirmed-player', 'outsider'] as const)
          expect(await shownTo(actor), actor).toBeNull();

        for (const actor of [
          'creator-only',
          'keeper-only',
          'confirmed-player',
          'outsider',
          'anonymous',
        ] as const) {
          const { client } = actors[actor];
          const read = await client.rpc('get_session_channel_template', {
            p_session_id: sessionId,
          });
          // 返る列に、テンプレートの中身が無い
          expect(JSON.stringify(read), actor).not.toContain('秘密の構成');
          if (actor === 'anonymous')
            expect(read.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          const direct = await Promise.all([
            client.from('session_channel_templates').select('*'),
            client.from('users').select('discord_account_id'),
            client
              .from('game_sessions')
              .select('session_channel_templates(template_id)')
              .eq('game_session_id', sessionId),
          ]);
          expect(
            direct.map(({ error }) => error?.code),
            actor,
          ).toEqual(Array(3).fill(INSUFFICIENT_PRIVILEGE));
        }
        // 構成に選ばれても、テンプレートの表からは本人のほかに読めない
        const contents = await actors['keeper-only'].client
          .from('discord_channel_templates')
          .select('channels')
          .eq('template_id', templateId);
        expect(contents).toMatchObject({ error: null, data: [] });
        completeIntegrationCheck(evidence, GET, 'response');
        completeIntegrationCheck(evidence, GET, 'authorization');
        completeIntegrationCheck(evidence, SET, 'rls');
      });
    },
  );

  test(
    '選ばれているテンプレートを作った人が消すと、構成は標準に戻る',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-deleted',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(
        context,
        'creator-only',
        async (fixture, evidence) => {
          const { as, templateOf, choose, shownTo } = templateTools(fixture);
          const templateId = await templateOf('creator-only', 'いつもの卓');
          expect(await choose('creator-only', templateId)).toEqual(SAVED);

          expect(
            await as('creator-only', () =>
              deleteChannelTemplateAction(templateId),
            ),
          ).toMatchObject({ success: true });
          for (const actor of ['creator-only', 'keeper-only'] as const)
            expect(await shownTo(actor), actor).toEqual(STANDARD);
          completeIntegrationCheck(evidence, GET, 'response');
        },
      );
    },
  );

  test(
    'チャンネルを作成済みのセッションでは、構成を変えられず、作成に使ったテンプレートの名前が返る',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-created',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(
        context,
        'creator-only',
        async (fixture, evidence) => {
          const { admin, sessionId, choose, chooseDirectly, shownTo } =
            templateTools(fixture);
          expect(await choose('creator-only', 'simple')).toEqual(SAVED);
          await withCreatedChannels(admin, sessionId, async () => {
            const shown = {
              templateId: 'simple',
              name: 'シンプル',
              ownerName: null,
              unlinkedUserIds: [],
              isCreating: false,
              created: {
                templateName: 'テキストのみ',
                channelCount: 0,
                isDeleting: false,
                isDeletionFailed: false,
                openChannel: null,
              },
            };
            expect(await shownTo('creator-only')).toEqual(shown);

            for (const templateId of ['text_only', 'standard']) {
              expect(await choose('creator-only', templateId)).toEqual({
                success: false,
                error: { message: CREATED },
              });
              expect(
                (await chooseDirectly('creator-only', templateId)).error?.code,
              ).toBe(CONFLICT);
            }
            expect(await shownTo('creator-only')).toEqual(shown);
          });
          completeIntegrationCheck(evidence, ACTION, 'validation');
          completeIntegrationCheck(evidence, SET, 'validation');
        },
      );
    },
  );

  test(
    '主催者には、作っている途中は作成中であることが、作り終えると最初のテキストチャンネルの URL が返る',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-progress',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(
        context,
        'creator-only',
        async (fixture, evidence) => {
          const { as, admin, sessionId, shownTo, reopen } =
            templateTools(fixture);
          /** 記録があるときに、主催者へ返るもの。主催者でない人には何も返らない */
          const showWith = async (
            record: Parameters<typeof withCreatedChannels>[3],
          ) => {
            let shown: Awaited<ReturnType<typeof shownTo>> = null;
            await withCreatedChannels(
              admin,
              sessionId,
              async () => {
                shown = await shownTo('keeper-only');
                expect(await shownTo('creator-only')).toEqual(shown);
                for (const actor of ['confirmed-player', 'outsider'] as const)
                  expect(await shownTo(actor), actor).toBeNull();
              },
              record,
            );
            return shown;
          };
          const minutesAgo = (minutes: number) =>
            new Date(Date.now() - minutes * 60 * 1000).toISOString();

          expect(
            await showWith({ is_ready: false, created_at: minutesAgo(19) }),
          ).toEqual({ ...STANDARD, isCreating: true });
          // 途中で止まったまま残った記録では、作成中のままにしない
          expect(
            await showWith({ is_ready: false, created_at: minutesAgo(21) }),
          ).toEqual(STANDARD);
          await withCreatedChannels(
            admin,
            sessionId,
            async () => {
              expect(await reopen('creator-only')).toEqual({
                status: 'creating',
                templateName: STANDARD.name,
              });
              const progress = await as('creator-only', () =>
                getChannelProgressAction(sessionId),
              );
              expect(progress).toEqual(ok('creating'));
            },
            { is_ready: false },
          );

          const voice = { channel_id: '400000000000000001', kind: 'voice' };
          const texts = ['400000000000000003', '400000000000000002'].map(
            (channel_id) => ({ channel_id, kind: 'text' }),
          );
          expect(
            await showWith({
              created_at: minutesAgo(60),
              channels: [voice, ...texts],
            }),
          ).toMatchObject({
            isCreating: false,
            created: {
              channelCount: 3,
              openChannel: {
                guildId: '100000000000000001',
                channelId: '400000000000000003',
              },
            },
          });
          expect(await showWith({ channels: [voice] })).toMatchObject({
            created: { channelCount: 1, openChannel: null },
          });
          completeIntegrationCheck(evidence, GET, 'response');
          completeIntegrationCheck(
            evidence,
            DETAIL_ACTIONS.channelProgress,
            'response',
          );
        },
      );
    },
  );

  test(
    '作成画面で選んだ構成が、作られたセッションの詳細に表示される',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-create',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(
        context,
        'creator-only',
        async (fixture, evidence) => {
          const { admin, as, templateOf } = templateTools(fixture);
          const own = await templateOf('creator-only', 'いつもの卓');
          const others = await templateOf('outsider', 'よその卓');
          const sessionName = `作成 ${ulid()}`;
          const create = (
            channelTemplateId: string,
            sessionId = ulid(),
            operator: 'creator-only' | 'outsider' = 'creator-only',
          ) =>
            as(operator, () =>
              createSessionAction(
                sessionId,
                sessionFormSchema.parse({
                  sessionName,
                  sessionDescription: '遊びましょう',
                  scheduleType: 'later',
                  channelTemplateId,
                }),
              ),
            );
          try {
            expect(await create(others)).toEqual({
              success: false,
              error: { message: MISSING },
            });
            const { data: rejected } = await admin
              .from('game_sessions')
              .select('game_session_id')
              .eq('session_name', sessionName);
            expect(rejected).toEqual([]);

            for (const templateId of [own, 'text_only', 'standard']) {
              const sessionId = ulid();
              const result = await create(templateId, sessionId);
              if (!result.success) throw new Error(result.error.message);
              const view = await as('creator-only', () =>
                loadSessionDetailView(sessionId),
              );
              if (!view.success) throw view.error;
              expect(view.data.channelTemplate).toMatchObject({
                status: 'selectable',
                templateId,
              });

              // 応答が届かずに送り直しても増えず、ほかの利用者の作成には使われない
              expect(await create(templateId, sessionId)).toEqual(
                ok(undefined),
              );
              expect(
                await create('standard', sessionId, 'outsider'),
              ).toMatchObject({ success: false, error: { isIdTaken: true } });
              const { data: saved } = await admin
                .from('game_sessions')
                .select('created_by_id')
                .eq('game_session_id', sessionId);
              expect(saved).toEqual([
                {
                  created_by_id:
                    fixture.actors['creator-only'].identity.appUserId,
                },
              ]);
            }
            const { data: all } = await admin
              .from('game_sessions')
              .select('game_session_id')
              .eq('session_name', sessionName);
            expect(all).toHaveLength(3);
            completeIntegrationCheck(evidence, GET, 'response');
          } finally {
            const { error } = await admin
              .from('game_sessions')
              .delete()
              .eq('session_name', sessionName);
            expect(error).toBeNull();
          }
        },
      );
    },
  );

  test(
    'これからチャンネルを作るセッションだけを、テンプレートを作った人にだけ数えて返す',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-template-count',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(
        context,
        'creator-only',
        async (fixture, evidence) => {
          const { admin, as, sessionId, templateOf, choose } =
            templateTools(fixture);
          const { actors } = fixture;
          const own = await templateOf('creator-only', 'いつもの卓');
          const countFor = async (actor: Person) => {
            const result = await as(actor, countTemplateSessions);
            if (!result.success) throw result.error;
            return [...result.data];
          };
          const setPhase = async (
            phase: Database['public']['Enums']['session_phase'],
          ) => {
            const { error } = await admin
              .from('game_sessions')
              .update({ session_phase: phase })
              .eq('game_session_id', sessionId);
            expect(error).toBeNull();
          };
          const { data: before } = await admin
            .from('game_sessions')
            .select('session_phase')
            .eq('game_session_id', sessionId)
            .single();
          if (isNil(before)) throw new Error('セッションがありません');

          expect(await countFor('creator-only')).toEqual([]);
          expect(await choose('creator-only', own)).toEqual(SAVED);
          expect(await countFor('creator-only')).toEqual([[own, 1]]);
          // 同じセッションのほかの主催者にも、ほかの人のテンプレートの件数は返さない
          for (const actor of ['keeper-only', 'outsider'] as const)
            expect(await countFor(actor), actor).toEqual([]);
          const anonymous = await actors.anonymous.client.rpc(
            'count_channel_template_sessions',
          );
          expect(anonymous.error?.code).toBe(INSUFFICIENT_PRIVILEGE);

          for (const phase of ['COMPLETED', 'CANCELLED'] as const) {
            await setPhase(phase);
            expect(await countFor('creator-only'), phase).toEqual([]);
          }
          await setPhase(before.session_phase);
          expect(await countFor('creator-only')).toEqual([[own, 1]]);

          await withCreatedChannels(admin, sessionId, async () => {
            expect(await countFor('creator-only')).toEqual([]);
          });
          completeIntegrationCheck(evidence, COUNT, 'response');
          completeIntegrationCheck(evidence, COUNT, 'authorization');
        },
      );
    },
  );
});
