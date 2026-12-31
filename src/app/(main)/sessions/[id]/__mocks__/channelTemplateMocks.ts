import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';

import type { SessionChannelTemplateView } from '../../interface';

const mockOwnTemplates = [
  {
    templateId: '01J00000000000000000000002',
    name: 'いつもの CoC 卓',
    channels: CHANNEL_TEMPLATE_PRESETS.simple.channels,
  },
  {
    templateId: '01J00000000000000000000001',
    name: '密談多めの卓',
    channels: CHANNEL_TEMPLATE_PRESETS.standard.channels,
  },
];

/** まだ選んでいないセッション */
export const mockSelectableTemplate = {
  status: 'selectable',
  templateId: 'standard',
  ownTemplates: mockOwnTemplates,
  othersTemplate: undefined,
} satisfies SessionChannelTemplateView;

/** チャンネルを作ったあとのセッション */
export const mockCreatedTemplate = {
  status: 'created',
  templateName: 'いつもの CoC 卓',
} satisfies SessionChannelTemplateView;
