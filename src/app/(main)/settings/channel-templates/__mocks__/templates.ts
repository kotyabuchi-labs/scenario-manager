import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';
import type {
  OpenedShareLink,
  SavedChannelTemplate,
  SharedChannelTemplate,
  TemplateSelection,
} from '../interface';

const channel = (
  name: string,
  overrides: Partial<TemplateChannel> = {},
): TemplateChannel => ({
  name,
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'hidden',
  target: 'all',
  slots: [],
  ...overrides,
});

export const cocTemplate: SavedChannelTemplate = {
  templateId: '01KDHCOCTEMPLATE0000000000',
  name: 'いつもの CoC 卓',
  updatedAt: '2026-12-20T12:00:00+00:00',
  shareId: null,
  channels: [
    channel('一般'),
    channel('共通情報', { playerAccess: 'read' }),
    channel('PC', { isPerPlayer: true }),
    channel('HO', { isPerPlayer: true, playerAccess: 'read' }),
    channel('観戦', { spectatorAccess: 'write' }),
    channel('全体会議', { kind: 'voice', spectatorAccess: 'write' }),
    channel('密談 PC1・PC2', {
      kind: 'voice',
      target: 'slots',
      slots: [1, 2],
    }),
    channel('密談場所1', { kind: 'voice' }),
  ],
};

export const mysteryTemplate: SavedChannelTemplate = {
  templateId: '01KDHMADAMYSTEMPLATE000000',
  name: 'マダミス 6人用',
  updatedAt: '2026-12-10T12:00:00+00:00',
  shareId: null,
  channels: [
    channel('一般'),
    channel('全体会議', { kind: 'voice', spectatorAccess: 'write' }),
  ],
};

export const templates = [cocTemplate, mysteryTemplate];

/** 上限の件数まで保存したとき */
export const fullTemplates: SavedChannelTemplate[] = Array.from(
  { length: MAX_TEMPLATES_PER_USER },
  (_, index) => ({
    ...mysteryTemplate,
    templateId: `01KDHTEMPLATE${`${index}`.padStart(13, '0')}`,
    name: `テンプレート${index + 1}`,
  }),
);

export const editingCoc: TemplateSelection = {
  status: 'saved',
  template: cocTemplate,
  sessionCount: 2,
};

export const sharedTemplate: SharedChannelTemplate = {
  name: cocTemplate.name,
  channels: cocTemplate.channels,
  ownerName: 'ミナ',
};

export const openedShareLink: OpenedShareLink = {
  input: 'K7M2-QX9R-4TBN',
  result: { success: true, data: sharedTemplate },
};
