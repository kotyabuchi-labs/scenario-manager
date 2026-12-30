import {
  type ChannelTemplate,
  channelTemplateSchema,
  countCreatedChannels,
  MAX_CREATED_CHANNELS,
  MAX_TEMPLATE_CHANNELS,
} from '@/lib/channelTemplates/schema';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

type ChannelIssues = { name?: string; slots?: string };

type TemplateIssues = {
  /** テンプレートの名前の誤り */
  name: string | undefined;
  /** チャンネルごとの誤り。並びの順 */
  channels: ChannelIssues[];
  /** 並び全体の誤り。直すと保存できることを、状態の欄に出す */
  list: string | undefined;
  isTooMany: boolean;
};

const findListIssue = ({
  channels,
}: ChannelTemplate): Pick<TemplateIssues, 'list' | 'isTooMany'> => {
  if (channels.length > MAX_TEMPLATE_CHANNELS) {
    return {
      list: `チャンネルは${MAX_TEMPLATE_CHANNELS}種類までです。減らすと保存できます`,
      isTooMany: true,
    };
  }
  if (countCreatedChannels(channels, MAX_PLAYER_SLOTS) > MAX_CREATED_CHANNELS) {
    return {
      list: '作られるチャンネルが多すぎます。減らすと保存できます',
      isTooMany: true,
    };
  }
  return {
    list: channels.every(({ kind }) => kind !== 'text')
      ? 'テキストチャンネルを1つ以上入れると保存できます'
      : undefined,
    isTooMany: false,
  };
};

/** 保存するときと同じ規則で内容を確かめ、直すところごとに分ける */
export const findTemplateIssues = (
  template: ChannelTemplate,
): TemplateIssues => {
  const issues = channelTemplateSchema.safeParse(template).error?.issues ?? [];
  const findMessage = (...path: (string | number)[]) =>
    issues.find((issue) =>
      path.every((segment, index) => issue.path[index] === segment),
    )?.message;

  return {
    name: findMessage('name'),
    channels: template.channels.map((_, index) => {
      const name = findMessage('channels', index, 'name');
      const slots = findMessage('channels', index, 'slots');
      return { ...(name && { name }), ...(slots && { slots }) };
    }),
    ...findListIssue(template),
  };
};

export type { ChannelIssues, TemplateIssues };
