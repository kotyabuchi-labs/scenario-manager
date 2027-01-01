import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';

export const mockOwnTemplates = [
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
