import {
  CHANNEL_TEMPLATE_PRESETS,
  channelTemplatePresetIdSchema,
  DEFAULT_TEMPLATE_ID,
} from './presets';

import type { ChannelTemplate } from './schema';

/** 選べる、自分のテンプレート */
type OwnChannelTemplate = ChannelTemplate & { templateId: string };

/** セッションに選ばれている、ほかの主催者のテンプレート。中身は受け取らない */
type OthersChannelTemplate = {
  templateId: string;
  name: string;
  ownerName: string;
};

/** チャンネル構成の選択肢 */
type TemplateChoice = {
  value: string;
  label: string;
  description: string;
  group: string;
};

/** チャンネルの種類の数と、PL 別のチャンネルの有無 */
export const summarizeTemplate = ({
  channels,
}: Pick<ChannelTemplate, 'channels'>) => {
  const hasPerPlayer = channels.some(
    ({ audience }) => audience === 'per_player',
  );
  return `${channels.length}種類・PL別${hasPerPlayer ? 'あり' : 'なし'}`;
};

/** ほかの主催者のテンプレートを、作った人の名前で示す文 */
export const othersTemplateLabel = (ownerName: string) =>
  `${ownerName}のテンプレート`;

/** 選んでいる構成の、欄に添える説明。ほかの主催者のものは作った人、それ以外は中身の要約 */
export const describeTemplate = (
  templateId: string,
  ownTemplates: OwnChannelTemplate[],
  othersTemplate: OthersChannelTemplate | undefined,
): string | null => {
  if (templateId === othersTemplate?.templateId)
    return othersTemplateLabel(othersTemplate.ownerName);
  const preset = channelTemplatePresetIdSchema.safeParse(templateId);
  const template = preset.success
    ? CHANNEL_TEMPLATE_PRESETS[preset.data]
    : ownTemplates.find((own) => own.templateId === templateId);
  return template ? summarizeTemplate(template) : null;
};

/** 選んでいる構成。自分のテンプレートが消えていれば標準にする */
export const availableTemplateId = (
  templateId: string,
  ownTemplates: OwnChannelTemplate[],
): string =>
  channelTemplatePresetIdSchema.options.some((id) => id === templateId) ||
  ownTemplates.some((own) => own.templateId === templateId)
    ? templateId
    : DEFAULT_TEMPLATE_ID;

/** チャンネル構成の選択肢を、選ばれているほかの主催者のもの・自分のもの・既定のものの順に並べる */
export const listTemplateChoices = (
  ownTemplates: OwnChannelTemplate[],
  othersTemplate: OthersChannelTemplate | undefined,
): TemplateChoice[] => [
  ...(othersTemplate
    ? [
        {
          value: othersTemplate.templateId,
          label: othersTemplate.name,
          description: othersTemplateLabel(othersTemplate.ownerName),
          group: 'ほかの主催者のテンプレート',
        },
      ]
    : []),
  ...ownTemplates.map((template) => ({
    value: template.templateId,
    label: template.name,
    description: summarizeTemplate(template),
    group: '自分のテンプレート',
  })),
  ...channelTemplatePresetIdSchema.options.map((presetId) => {
    const { name, summary } = CHANNEL_TEMPLATE_PRESETS[presetId];
    return {
      value: presetId,
      label: name,
      description: summary,
      group: '既定のテンプレート',
    };
  }),
];

export type { OthersChannelTemplate, OwnChannelTemplate };
