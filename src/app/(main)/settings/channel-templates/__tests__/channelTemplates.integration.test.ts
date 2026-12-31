import { revalidatePath } from 'next/cache';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  deleteChannelTemplateAction,
  saveChannelTemplateAction,
} from '../actions';
import { getChannelTemplatesViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
  withUserRowRemoved,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { KEEPER, withSessions } from '@/__tests__/helpers/sessionsIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type {
  ChannelTemplate,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';

const SAVE =
  'action:src/app/(main)/settings/channel-templates/actions.ts#saveChannelTemplateAction';
const DELETE =
  'action:src/app/(main)/settings/channel-templates/actions.ts#deleteChannelTemplateAction';
const GUILD = '100000000000000001';
const INSUFFICIENT_PRIVILEGE = '42501';
const LIMIT_REACHED = 'PT429';
const LIMIT_MESSAGE =
  'テンプレートは20件までです。使わないものを削除すると、新しく作れます。';
const CONFLICT =
  '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';

type Person = Exclude<Actor, 'anonymous'>;

const channel = (
  overrides: Partial<TemplateChannel> = {},
): TemplateChannel => ({
  name: '一般',
  kind: 'text',
  audience: 'players',
  readOnly: false,
  slots: [],
  ...overrides,
});

const template = (
  name: string,
  channels: TemplateChannel[] = [channel()],
): ChannelTemplate => ({ name, channels });

const FULL = template('いつもの卓', [
  channel(),
  channel({ name: '共通情報', readOnly: true }),
  channel({ name: 'PC', audience: 'per_player' }),
  channel({ name: '密談', kind: 'voice', audience: 'slots', slots: [1, 3] }),
  channel({ name: '会議', kind: 'voice', audience: 'members' }),
]);

/** 利用者の種類で、画面と同じ Action と、画面を通さない DB の呼び出しを使えるようにする。 */
const templateTools = ({
  actors,
  journal,
}: ScenarioSearchIntegrationFixture) => {
  const admin = createIntegrationAdminClient();
  const idOf = (person: Person) => actors[person].identity.appUserId;
  const as = <T>(actor: Actor, operation: () => Promise<T>) =>
    withIntegrationRequest(actors[actor], journal.ownerTag, operation);
  const create = (actor: Actor, values: ChannelTemplate, templateId = ulid()) =>
    as(actor, () =>
      saveChannelTemplateAction({ templateId, updatedAt: null }, values),
    );
  return {
    admin,
    idOf,
    create,
    /** 保存できたことを確かめ、保存先を返す */
    mustCreate: async (actor: Person, values: ChannelTemplate) => {
      const templateId = ulid();
      const result = await create(actor, values, templateId);
      if (!result.success) throw new Error(result.error.message);
      return { templateId, updatedAt: result.data.updatedAt };
    },
    save: (
      actor: Actor,
      target: { templateId: string; updatedAt: string },
      values: ChannelTemplate,
    ) => as(actor, () => saveChannelTemplateAction(target, values)),
    remove: (actor: Actor, templateId: string) =>
      as(actor, () => deleteChannelTemplateAction(templateId)),
    /** 新しく開いた画面に届く一覧と、編集の欄に出すもの */
    open: async (actor: Actor, templateId: string | null = null) => {
      const view = await as(actor, () =>
        getChannelTemplatesViewModel({ template: templateId, from: null }),
      );
      if (view.status !== 'registered') throw new Error(view.status);
      return view;
    },
    /** RLS を通さずに読んだ、その利用者のすべての行 */
    rowsOf: async (person: Person) => {
      const { data, error } = await admin
        .from('discord_channel_templates')
        .select('*')
        .eq('owner_user_id', idOf(person))
        .order('template_id');
      if (error) throw new Error(error.message);
      return data;
    },
    /** 画面を通さずに使う、本人の JWT（未ログインなら匿名）のクライアント */
    direct: (actor: Actor) =>
      actors[actor].client.from('discord_channel_templates'),
  };
};

/** fixture の後始末は、記録に無い行が残る利用者を消さないので、作ったテンプレートを先に消す。 */
const withTemplates = (
  context: Parameters<typeof withScenarioSearchIntegrationFixture>[0],
  actor: Actor,
  operation: Parameters<typeof withScenarioSearchIntegrationFixture>[3],
) =>
  withScenarioSearchIntegrationFixture(
    context,
    [{ role: 'operator', actor }],
    [{ name: 'シナリオ' }],
    async (fixture, evidence) => {
      try {
        await operation(fixture, evidence);
      } finally {
        const { admin, idOf } = templateTools(fixture);
        const { error } = await admin
          .from('discord_channel_templates')
          .delete()
          .in('owner_user_id', [idOf('creator-only'), idOf('outsider')]);
        expect(error).toBeNull();
      }
    },
  );

describe.sequential('チャンネル構成のテンプレートの保存', () => {
  test(
    '保存したテンプレートは、開き直しても名前とチャンネルがそのまま残り、更新の新しい順に並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-save',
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
          const { create, mustCreate, save, open } = templateTools(fixture);
          const first = await mustCreate('creator-only', FULL);
          const second = await mustCreate('creator-only', template('  2つ目 '));
          const names = async () =>
            (await open('creator-only')).templates.map(({ name }) => name);
          expect(await names()).toEqual(['2つ目', 'いつもの卓']);
          // 応答が届かずに同じものを送り直しても、2つにならない
          expect(await create('creator-only', FULL, first.templateId)).toEqual({
            success: true,
            data: { updatedAt: first.updatedAt },
          });
          expect(await names()).toEqual(['2つ目', 'いつもの卓']);
          expect(
            (await open('creator-only', first.templateId)).selection,
          ).toEqual({
            status: 'saved',
            template: { ...first, ...FULL },
            sessionCount: 0,
          });

          const changed = template('直した卓', FULL.channels.toReversed());
          const saved = await save('creator-only', first, changed);
          if (!saved.success) throw new Error(saved.error.message);
          expect(Date.parse(saved.data.updatedAt)).toBeGreaterThan(
            Date.parse(first.updatedAt),
          );
          expect(await names()).toEqual(['直した卓', '2つ目']);
          const view = await open('creator-only', first.templateId);
          expect(view.selection).toEqual({
            status: 'saved',
            template: {
              templateId: first.templateId,
              updatedAt: saved.data.updatedAt,
              ...changed,
            },
            sessionCount: 0,
          });
          expect(
            view.templates.find(
              ({ templateId }) => templateId === second.templateId,
            ),
          ).toEqual({ ...second, ...template('2つ目') });
          expect(revalidatePath).toHaveBeenCalledWith(
            '/settings/channel-templates',
          );
          completeIntegrationCheck(evidence, SAVE, 'persist');
        },
      );
    },
  );

  test(
    'ログインしていない呼び出しでは、どの経路でもテンプレートを読めず、増えも変わりも消えもしない',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-guest-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'anonymous', async (fixture, evidence) => {
        const tools = templateTools(fixture);
        const target = await tools.mustCreate('creator-only', FULL);
        const before = await tools.rowsOf('creator-only');
        const denied = {
          success: false,
          error: { reason: 'unauthenticated', message: 'ログインが必要です' },
        };

        expect(await tools.create('anonymous', FULL)).toEqual(denied);
        expect(await tools.save('anonymous', target, template('別'))).toEqual(
          denied,
        );
        expect(await tools.remove('anonymous', target.templateId)).toEqual(
          denied,
        );
        for (const { error } of [
          await tools.direct('anonymous').select('*'),
          await tools.direct('anonymous').insert({
            template_id: ulid(),
            owner_user_id: tools.idOf('creator-only'),
            ...FULL,
          }),
          await tools
            .direct('anonymous')
            .update({ name: '別' })
            .eq('template_id', target.templateId),
          await tools
            .direct('anonymous')
            .delete()
            .eq('template_id', target.templateId),
        ])
          expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);

        expect(await tools.rowsOf('creator-only')).toEqual(before);
        completeIntegrationCheck(evidence, SAVE, 'authorization');
        completeIntegrationCheck(evidence, DELETE, 'authorization');
      });
    },
  );

  test(
    '他人のテンプレートは、一覧にも URL の指定にも DB の直接の読み出しにも出ず、変えることも消すこともできない',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-own-only',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'outsider', async (fixture, evidence) => {
        const tools = templateTools(fixture);
        const target = await tools.mustCreate('creator-only', FULL);
        const own = await tools.mustCreate('outsider', template('自分の卓'));
        const before = await tools.rowsOf('creator-only');

        const view = await tools.open('outsider', target.templateId);
        expect(view.templates.map(({ templateId }) => templateId)).toEqual([
          own.templateId,
        ]);
        // 消えたテンプレートを指したときと見分けられない
        expect(view.selection).toEqual({ status: 'not-found' });
        expect((await tools.open('outsider', ulid())).selection).toEqual(
          view.selection,
        );
        const read = await tools
          .direct('outsider')
          .select('template_id')
          .eq('template_id', target.templateId);
        expect(read).toMatchObject({ error: null, data: [] });

        const conflict = {
          success: false,
          error: { message: CONFLICT, latest: null },
        };
        expect(await tools.save('outsider', target, template('別'))).toEqual(
          conflict,
        );
        expect(
          await tools.create('outsider', template('別'), target.templateId),
        ).toEqual(conflict);
        await tools.remove('outsider', target.templateId);

        const inserted = await tools.direct('outsider').insert({
          template_id: ulid(),
          owner_user_id: tools.idOf('creator-only'),
          ...FULL,
        });
        expect(inserted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
        const given = await tools
          .direct('outsider')
          .update({ owner_user_id: tools.idOf('creator-only') })
          .eq('template_id', own.templateId);
        expect(given.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
        const updated = await tools
          .direct('outsider')
          .update({ name: '別', channels: [] })
          .eq('template_id', target.templateId)
          .select('template_id');
        expect(updated).toMatchObject({ error: null, data: [] });
        const deleted = await tools
          .direct('outsider')
          .delete()
          .eq('template_id', target.templateId)
          .select('template_id');
        expect(deleted).toMatchObject({ error: null, data: [] });

        expect(await tools.rowsOf('creator-only')).toEqual(before);
        completeIntegrationCheck(evidence, SAVE, 'authorization');
        completeIntegrationCheck(evidence, DELETE, 'authorization');
      });
    },
  );

  test(
    '規則に合わない内容は、画面を通さずに保存の操作を呼んでも保存されない',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-input',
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
          const tools = templateTools(fixture);
          const target = await tools.mustCreate('creator-only', FULL);
          const before = await tools.rowsOf('creator-only');
          const perPlayer = channel({ name: 'PC', audience: 'per_player' });
          const invalid: ChannelTemplate[] = [
            // テンプレートの名前
            template(''),
            template('  '),
            template('あ'.repeat(51)),
            // チャンネルの名前。番号を付けるものは、番号を含めて数える
            template('卓', [channel({ name: ' ' })]),
            template('卓', [channel({ name: 'あ'.repeat(101) })]),
            template('卓', [{ ...perPlayer, name: 'あ'.repeat(100) }]),
            // 対象の番号
            template('卓', [channel({ audience: 'slots', slots: [] })]),
            template('卓', [channel({ audience: 'slots', slots: [9] })]),
            // チャンネルの数
            template('卓', []),
            template(
              '卓',
              Array.from({ length: 21 }, () => channel()),
            ),
            template('卓', [
              perPlayer,
              perPlayer,
              perPlayer,
              channel(),
              channel(),
            ]),
            // テキストチャンネル
            template('卓', [channel({ kind: 'voice' })]),
          ];
          for (const values of invalid) {
            for (const result of [
              await tools.create('creator-only', values),
              await tools.save('creator-only', target, values),
            ])
              expect(result).toEqual({
                success: false,
                error: { message: expect.stringMatching(/./) },
              });
          }
          expect(await tools.rowsOf('creator-only')).toEqual(before);

          // 上限ちょうどは保存できる
          await tools.mustCreate(
            'creator-only',
            template('あ'.repeat(50), [
              { ...perPlayer, name: 'あ'.repeat(99) },
              perPlayer,
              perPlayer,
              channel({ name: 'あ'.repeat(100) }),
            ]),
          );
          await tools.mustCreate(
            'creator-only',
            template(
              '20種類',
              Array.from({ length: 20 }, () => channel()),
            ),
          );
          completeIntegrationCheck(evidence, SAVE, 'validation');
        },
      );
    },
  );

  test(
    '20件を超える分は、同時に送っても DB を直接呼んでも保存されず、消すとまた作れる',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-limit',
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
          const tools = templateTools(fixture);
          const row = () => ({
            template_id: ulid(),
            owner_user_id: tools.idOf('creator-only'),
            ...template('卓'),
          });
          const seeded = await tools.admin
            .from('discord_channel_templates')
            .insert(Array.from({ length: 18 }, row));
          expect(seeded.error).toBeNull();

          const codes = await Promise.all(
            Array.from({ length: 4 }, async () => {
              const { error } = await tools
                .direct('creator-only')
                .insert(row());
              return error?.code ?? 'saved';
            }),
          );
          expect(codes.toSorted()).toEqual([
            LIMIT_REACHED,
            LIMIT_REACHED,
            'saved',
            'saved',
          ]);
          expect(await tools.create('creator-only', FULL)).toEqual({
            success: false,
            error: { message: LIMIT_MESSAGE },
          });
          const rows = await tools.rowsOf('creator-only');
          expect(rows).toHaveLength(20);

          // ほかの利用者の件数は数えない。上限に達していても、保存済みのものは直せる
          await tools.mustCreate('outsider', FULL);
          const [oldest] = rows;
          if (!oldest) throw new Error('テンプレートがありません');
          const target = {
            templateId: oldest.template_id,
            updatedAt: oldest.updated_at,
          };
          expect(
            await tools.save('creator-only', target, template('直した卓')),
          ).toMatchObject({ success: true });
          await tools.remove('creator-only', target.templateId);
          await tools.mustCreate('creator-only', FULL);
          completeIntegrationCheck(evidence, SAVE, 'validation');
        },
      );
    },
  );

  test(
    '2つの画面で開いて片方で保存すると、もう片方の古い内容は受け付けられず、先に保存した内容が残る',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-concurrent',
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
          const { mustCreate, save, create, remove, rowsOf } =
            templateTools(fixture);
          const target = await mustCreate('creator-only', FULL);
          const first = await save(
            'creator-only',
            target,
            template('先の画面'),
          );
          if (!first.success) throw new Error(first.error.message);
          const stored = {
            templateId: target.templateId,
            updatedAt: first.data.updatedAt,
            ...template('先の画面'),
          };
          const after = await rowsOf('creator-only');

          expect(
            await save('creator-only', target, template('後の画面')),
          ).toEqual({
            success: false,
            error: { message: CONFLICT, latest: stored },
          });
          // 応答が届かずに送り直した保存は、同じ内容なら成功として扱い、2つ作らない
          expect(
            await save('creator-only', target, template('先の画面')),
          ).toEqual({ success: true, data: { updatedAt: stored.updatedAt } });
          expect(
            await create(
              'creator-only',
              template('先の画面'),
              target.templateId,
            ),
          ).toEqual({ success: true, data: { updatedAt: stored.updatedAt } });
          expect(await rowsOf('creator-only')).toEqual(after);

          await remove('creator-only', target.templateId);
          expect(
            await save('creator-only', stored, template('後の画面')),
          ).toEqual({
            success: false,
            error: { message: CONFLICT, latest: null },
          });
          expect(await rowsOf('creator-only')).toEqual([]);
          completeIntegrationCheck(evidence, SAVE, 'validation');
        },
      );
    },
  );

  test(
    '削除したテンプレートは開き直しても戻らず、既に消えているものを消しても同じ結果になる',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-delete',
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
          const { mustCreate, remove, open } = templateTools(fixture);
          const target = await mustCreate('creator-only', FULL);
          const other = await mustCreate('creator-only', template('残す卓'));
          const done = { success: true, data: undefined };
          expect(await remove('creator-only', target.templateId)).toEqual(done);
          expect(await remove('creator-only', target.templateId)).toEqual(done);

          const view = await open('creator-only', target.templateId);
          expect(view.selection).toEqual({ status: 'not-found' });
          expect(view.templates.map(({ templateId }) => templateId)).toEqual([
            other.templateId,
          ]);
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
      );
    },
  );

  test(
    '利用者を削除すると、その利用者のテンプレートだけが消える',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-user-deleted',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'outsider', async (fixture, evidence) => {
        const { idOf, mustCreate, rowsOf } = templateTools(fixture);
        await mustCreate('outsider', FULL);
        await mustCreate('creator-only', FULL);
        const others = await rowsOf('creator-only');
        await withUserRowRemoved(idOf('outsider'), async () => {
          expect(await rowsOf('outsider')).toEqual([]);
          expect(await rowsOf('creator-only')).toEqual(others);
        });
        completeIntegrationCheck(evidence, SAVE, 'persist');
      });
    },
  );

  test(
    'テンプレートを直しても消しても、作成済みのチャンネルの記録は変わらない',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-created-unaffected',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'creator-only',
        [{ session_name: '卓', participants: [KEEPER] }],
        async (fixture, evidence) => {
          const { admin, mustCreate, save, remove } = templateTools(fixture);
          const target = await mustCreate('creator-only', FULL);
          const sessionId = fixture.search.sessionIdByName.get('卓');
          if (!sessionId) throw new Error('セッションがありません');
          const guild = await admin.from('discord_guilds').insert({
            guild_id: GUILD,
            configured_by_discord_id: '300000000000000001',
          });
          expect(guild.error).toBeNull();
          try {
            const created = await admin
              .from('session_discord_channels')
              .insert({
                session_id: sessionId,
                guild_id: GUILD,
                template_id: target.templateId,
                channels: [{ channelId: '200000000000000001', ...channel() }],
                synced_members: {},
              });
            expect(created.error).toBeNull();
            const read = async () => {
              const { data, error } = await admin
                .from('session_discord_channels')
                .select('*')
                .eq('session_id', sessionId)
                .single();
              if (error) throw new Error(error.message);
              return data;
            };
            const before = await read();

            expect(
              await save('creator-only', target, template('別の構成')),
            ).toMatchObject({ success: true });
            expect(await read()).toEqual(before);
            await remove('creator-only', target.templateId);
            expect(await read()).toEqual(before);
          } finally {
            // 作成の記録は、サーバーの行と一緒に消える
            const removed = await admin
              .from('discord_guilds')
              .delete()
              .eq('guild_id', GUILD);
            expect(removed.error).toBeNull();
          }
          completeIntegrationCheck(evidence, SAVE, 'persist');
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
      );
    },
  );
});
