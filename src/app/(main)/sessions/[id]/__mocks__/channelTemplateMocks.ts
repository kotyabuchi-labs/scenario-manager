import { mockOwnTemplates } from '../../__mocks__/ownTemplates';

import type { SessionChannelTemplateView } from '../../interface';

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
  channelCount: 9,
  isDeleting: false,
  isDeletionFailed: false,
} satisfies SessionChannelTemplateView;
