import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  channel,
  FULL,
  template,
  templateTools,
  withTemplates,
} from '@/__tests__/helpers/channelTemplatesIntegration';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';

const ACTIONS = 'action:src/app/(main)/settings/channel-templates/actions.ts';
const SET_SHARED = `${ACTIONS}#setTemplateSharedAction`;
const PREVIEW = `${ACTIONS}#previewSharedTemplateAction`;
const IMPORT = `${ACTIONS}#importSharedTemplateAction`;
const SHARE_RPC = 'rpc:share_channel_template';
const READ_RPC = 'rpc:get_shared_channel_template';
const INSUFFICIENT_PRIVILEGE = '42501';
const SHARE_ID = /^[0-9A-HJKMNP-TV-Z]{12}$/;

const failed = (message: string) => ({ success: false, error: { message } });
const NOT_FOUND = failed(
  'テンプレートが見つかりません。ID を確かめてください。',
);
const LOGIN_REQUIRED = {
  success: false,
  error: { reason: 'unauthenticated', message: 'ログインが必要です' },
};

describe.sequential('チャンネル構成のテンプレートの共有', () => {
  test(
    '共有を止めると、その ID では見られなくなり、もう一度始めると推測できない新しい ID になる',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-share-stop',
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
          const { templateId } = await tools.mustCreate('creator-only', FULL);
          const openedShareId = async () => {
            const { selection } = await tools.open('creator-only', templateId);
            return selection.status === 'saved'
              ? selection.template.shareId
              : undefined;
          };

          const used = new Set<string>();
          for (let round = 0; round < 5; round += 1) {
            const shareId = await tools.mustShare('creator-only', templateId);
            expect(shareId).toMatch(SHARE_ID);
            expect(used).not.toContain(shareId);
            used.add(shareId);
            expect(await openedShareId()).toBe(shareId);
            // 2つの画面で始めても、先に渡した ID は変わらない
            expect(await tools.mustShare('creator-only', templateId)).toBe(
              shareId,
            );
            expect(await tools.preview('outsider', shareId)).toMatchObject({
              success: true,
            });

            const stopped = { success: true, data: { shareId: null } };
            expect(await tools.unshare('creator-only', templateId)).toEqual(
              stopped,
            );
            expect(await tools.unshare('creator-only', templateId)).toEqual(
              stopped,
            );
            expect(await openedShareId()).toBeNull();
          }
          await tools.mustShare('creator-only', templateId);
          for (const shareId of used) {
            expect(await tools.preview('outsider', shareId)).toEqual(NOT_FOUND);
          }

          // 32種の文字を偏りなく使う。5回の60文字が、1種の文字や連番に固まらない
          expect(new Set([...used].join('')).size).toBeGreaterThan(15);
          // ID を自分で選んで共有を始めることはできない
          const chosen = await fixture.actors['creator-only'].client
            .from('discord_channel_template_shares')
            .update({ share_id: '000000000000' })
            .eq('template_id', templateId);
          expect(chosen.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
          completeIntegrationCheck(evidence, SET_SHARED, 'persist');
          completeIntegrationCheck(evidence, SHARE_RPC, 'persist');
        },
      );
    },
  );

  test(
    '共有中のテンプレートを直して保存すると、ID は変わらず、見える内容は直したあとのものになる',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-share-latest',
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
          const shareId = await tools.mustShare(
            'creator-only',
            target.templateId,
          );
          const { data: owner } = await tools.admin
            .from('users')
            .select('nickname')
            .eq('user_id', tools.idOf('creator-only'))
            .single();
          const shown = (values: typeof FULL) => ({
            success: true,
            data: { ...values, ownerName: owner?.nickname },
          });
          expect(await tools.preview('outsider', shareId)).toEqual(shown(FULL));

          const changed = template('直した卓', [channel({ name: '雑談' })]);
          // 共有を始めても版は進まないので、開いたままの画面から保存できる
          expect(
            await tools.save('creator-only', target, changed),
          ).toMatchObject({ success: true });
          expect(await tools.mustShare('creator-only', target.templateId)).toBe(
            shareId,
          );
          expect(await tools.preview('outsider', shareId)).toEqual(
            shown(changed),
          );
          completeIntegrationCheck(evidence, PREVIEW, 'response');
          completeIntegrationCheck(evidence, READ_RPC, 'response');
        },
      );
    },
  );

  for (const variant of ['anonymous', 'outsider'] as const) {
    test(
      `作った人でなければ、DB を直接呼んでも共有を始めることも止めることもできない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'channel-template-share-owner-only',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withTemplates(context, variant, async (fixture, evidence) => {
          const tools = templateTools(fixture);
          const { client } = fixture.actors[variant];
          const isGuest = variant === 'anonymous';
          const { templateId } = await tools.mustCreate('creator-only', FULL);
          const attack = async () => {
            const started = await tools.share(variant, templateId);
            expect(started).toEqual(
              isGuest
                ? LOGIN_REQUIRED
                : failed(
                    'テンプレートを共有できませんでした。時間をおいて、もう一度お試しください。',
                  ),
            );
            const direct = await client.rpc('share_channel_template', {
              p_template_id: templateId,
            });
            expect(direct.error?.code).toBe(
              isGuest ? INSUFFICIENT_PRIVILEGE : 'PT404',
            );
            const table = () => client.from('discord_channel_template_shares');
            const inserted = await table().insert({
              template_id: templateId,
              share_id: '000000000000',
            });
            expect(inserted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);

            expect(await tools.unshare(variant, templateId)).toEqual(
              isGuest
                ? LOGIN_REQUIRED
                : failed(
                    '共有を止められませんでした。時間をおいて、もう一度お試しください。',
                  ),
            );
            const deleted = await table()
              .delete()
              .eq('template_id', templateId)
              .select('template_id');
            if (isGuest) {
              expect(deleted.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            } else {
              expect(deleted).toMatchObject({ error: null, data: [] });
            }
          };

          await attack();
          expect(await tools.sharesOf(templateId)).toEqual([]);

          const shareId = await tools.mustShare('creator-only', templateId);
          const before = await tools.sharesOf(templateId);
          await attack();
          expect(await tools.sharesOf(templateId)).toEqual(before);
          expect(await tools.preview('outsider', shareId)).toMatchObject({
            success: true,
          });
          completeIntegrationCheck(evidence, SET_SHARED, 'authorization');
          completeIntegrationCheck(evidence, SHARE_RPC, 'authorization');
          completeIntegrationCheck(evidence, SHARE_RPC, 'rls');
        });
      },
    );

    test(
      `共有していないテンプレートは返らず、共有中のものも ID を指定しなければ取り出せない（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'channel-template-share-by-id-only',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withTemplates(context, variant, async (fixture, evidence) => {
          const tools = templateTools(fixture);
          const { client } = fixture.actors[variant];
          const isGuest = variant === 'anonymous';
          const secret = await tools.mustCreate('creator-only', FULL);
          const open = await tools.mustCreate('creator-only', template('公開'));
          const shareId = await tools.mustShare(
            'creator-only',
            open.templateId,
          );

          for (const input of [
            secret.templateId,
            open.templateId,
            '000000000000',
            '%',
            '____________',
            '',
          ]) {
            expect(await tools.preview(variant, input), input).toEqual(
              isGuest ? LOGIN_REQUIRED : NOT_FOUND,
            );
            const direct = await client.rpc('get_shared_channel_template', {
              p_share_id: input,
            });
            if (isGuest) {
              expect(direct.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            } else {
              expect(direct, input).toMatchObject({ error: null, data: [] });
            }
          }
          for (const table of [
            'discord_channel_template_shares',
            'discord_channel_templates',
          ] as const) {
            const listed = await client.from(table).select('template_id');
            if (isGuest) {
              expect(listed.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
            } else {
              expect(listed).toMatchObject({ error: null, data: [] });
            }
          }

          // ID を知っていても、ログインするまでは見られない
          expect(await tools.preview(variant, shareId)).toMatchObject(
            isGuest
              ? LOGIN_REQUIRED
              : { success: true, data: { name: '公開' } },
          );
          completeIntegrationCheck(evidence, PREVIEW, 'authorization');
          completeIntegrationCheck(evidence, READ_RPC, 'authorization');
        });
      },
    );
  }

  test(
    '取り込んだテンプレートは、元を直しても、共有を止めても、消しても変わらず、送り直しても2つにならない',
    {
      meta: {
        ledger: {
          caseId: 'channel-template-share-import',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withTemplates(context, 'outsider', async (fixture, evidence) => {
        const tools = templateTools(fixture);
        const source = await tools.mustCreate('creator-only', FULL);
        const importTo = (input: string, templateId: string) =>
          tools.importShared('outsider', input, templateId);

        // 共有していないものは取り込めない
        expect(await importTo(source.templateId, ulid())).toEqual(NOT_FOUND);
        expect(await tools.rowsOf('outsider')).toEqual([]);

        const shareId = await tools.mustShare(
          'creator-only',
          source.templateId,
        );
        expect(await tools.importShared('anonymous', shareId, ulid())).toEqual(
          LOGIN_REQUIRED,
        );
        const copyId = ulid();
        const added = { success: true, data: undefined };
        expect(await importTo(shareId, copyId)).toEqual(added);
        expect(await importTo(shareId, copyId)).toEqual(added);
        const copied = await tools.rowsOf('outsider');
        expect(copied).toEqual([
          expect.objectContaining({ template_id: copyId, ...FULL }),
        ]);
        // 取り込んだ写しは、共有していない状態から始まる
        expect(await tools.sharesOf(copyId)).toEqual([]);
        // ほかの人のテンプレートの ID を写しの ID にしても、上書きも成功もしない
        expect(await importTo(shareId, source.templateId)).toMatchObject({
          success: false,
        });

        expect(
          await tools.save('creator-only', source, template('別の卓')),
        ).toMatchObject({ success: true });
        await tools.unshare('creator-only', source.templateId);
        expect(await tools.rowsOf('outsider')).toEqual(copied);
        await tools.remove('creator-only', source.templateId);
        expect(await tools.rowsOf('creator-only')).toEqual([]);
        expect(await tools.rowsOf('outsider')).toEqual(copied);
        completeIntegrationCheck(evidence, IMPORT, 'persist');
        completeIntegrationCheck(evidence, IMPORT, 'authorization');
        completeIntegrationCheck(evidence, IMPORT, 'validation');
      });
    },
  );
});
