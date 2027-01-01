import { ulid } from 'ulid';
import { expect } from 'vitest';

import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from './integrationFixture';
import { withIntegrationRequest } from './integrationRequest';

import {
  deleteChannelTemplateAction,
  importSharedTemplateAction,
  previewSharedTemplateAction,
  saveChannelTemplateAction,
  setTemplateSharedAction,
} from '@/app/(main)/settings/channel-templates/actions';
import { getChannelTemplatesViewModel } from '@/app/(main)/settings/channel-templates/viewModel';

import type {
  ChannelTemplate,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';
import type { ScenarioSearchIntegrationFixture } from './integrationFixture';
import type { Actor } from './sessionsIntegration';

type Person = Exclude<Actor, 'anonymous'>;

export const channel = (
  overrides: Partial<TemplateChannel> = {},
): TemplateChannel => ({
  name: '一般',
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'hidden',
  target: 'all',
  slots: [],
  ...overrides,
});

export const template = (
  name: string,
  channels: TemplateChannel[] = [channel()],
): ChannelTemplate => ({ name, channels });

/** すべての種類のチャンネルを含むテンプレート */
export const FULL = template('いつもの卓', [
  channel(),
  channel({ name: '共通情報', playerAccess: 'read' }),
  channel({ name: 'PC', isPerPlayer: true }),
  channel({ name: '密談', kind: 'voice', target: 'slots', slots: [1, 3] }),
  channel({ name: '会議', kind: 'voice', spectatorAccess: 'write' }),
]);

/** 利用者の種類で、画面と同じ Action と、画面を通さない DB の呼び出しを使えるようにする。 */
export const templateTools = ({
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
  const share = (actor: Actor, templateId: string) =>
    as(actor, () => setTemplateSharedAction(templateId, true));
  return {
    admin,
    idOf,
    create,
    /** 保存できたことを確かめ、保存先を返す */
    mustCreate: async (actor: Person, values: ChannelTemplate) => {
      const templateId = ulid();
      const result = await create(actor, values, templateId);
      if (!result.success) throw new Error(result.error.message);
      return { templateId, updatedAt: result.data.updatedAt, shareId: null };
    },
    save: (
      actor: Actor,
      target: { templateId: string; updatedAt: string },
      values: ChannelTemplate,
    ) => as(actor, () => saveChannelTemplateAction(target, values)),
    remove: (actor: Actor, templateId: string) =>
      as(actor, () => deleteChannelTemplateAction(templateId)),
    share,
    unshare: (actor: Actor, templateId: string) =>
      as(actor, () => setTemplateSharedAction(templateId, false)),
    /** 共有できたことを確かめ、ID を返す */
    mustShare: async (actor: Person, templateId: string) => {
      const result = await share(actor, templateId);
      if (!result.success) throw new Error(result.error.message);
      if (result.data.shareId === null) throw new Error('ID がありません');
      return result.data.shareId;
    },
    preview: (actor: Actor, input: string) =>
      as(actor, () => previewSharedTemplateAction(input)),
    importShared: (actor: Actor, input: string, templateId: string) =>
      as(actor, () => importSharedTemplateAction(input, templateId)),
    /** 新しく開いた画面に届く一覧と、編集の欄に出すもの */
    open: async (actor: Actor, templateId: string | null = null) => {
      const view = await as(actor, () =>
        getChannelTemplatesViewModel({
          template: templateId,
          from: null,
          share: null,
        }),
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
    /** RLS を通さずに読んだ、そのテンプレートの共有の行 */
    sharesOf: async (templateId: string) => {
      const { data, error } = await admin
        .from('discord_channel_template_shares')
        .select('*')
        .eq('template_id', templateId);
      if (error) throw new Error(error.message);
      return data;
    },
    /** 画面を通さずに使う、本人の JWT（未ログインなら匿名）のクライアント */
    direct: (actor: Actor) =>
      actors[actor].client.from('discord_channel_templates'),
  };
};

/** fixture の後始末は、記録に無い行が残る利用者を消さないので、作ったテンプレートを先に消す。 */
export const withTemplates = (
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
