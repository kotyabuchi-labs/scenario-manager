import { mockOwnTemplates } from '../../__mocks__/ownTemplates';

import type {
  SessionChannelTemplateView,
  UnlinkedParticipant,
} from '../../interface';

/** まだ選んでいないセッション */
export const mockSelectableTemplate = {
  status: 'selectable',
  templateId: 'standard',
  ownTemplates: mockOwnTemplates,
  othersTemplate: undefined,
  unlinkedParticipants: [],
} satisfies SessionChannelTemplateView;

/** チャンネルを作っている途中のセッション */
export const mockCreatingTemplate = {
  status: 'creating',
  templateName: 'いつもの CoC 卓',
} satisfies SessionChannelTemplateView;

/** チャンネルを作ったあとのセッション */
export const mockCreatedTemplate = {
  status: 'created',
  templateName: 'いつもの CoC 卓',
  channelCount: 9,
  isDeleting: false,
  isDeletionFailed: false,
  openChannel: {
    guildId: '900000000000000001',
    channelId: '900000000000000002',
  },
  unlinkedParticipants: [],
} satisfies SessionChannelTemplateView;

export const mockUnlinkedParticipants: UnlinkedParticipant[] = [
  { userId: '01HPLAYER000000000000000011', name: '潮見', image: null },
  {
    userId: '01HPLAYER000000000000000012',
    name: 'ミナ',
    image: '/storybook/avatar-ren.jpg',
  },
  {
    userId: '01HPLAYER000000000000000013',
    name: '星降る夜の灯台守と七つの海の物語をめぐる旅の記録を書きつづる人',
    image: null,
  },
];
