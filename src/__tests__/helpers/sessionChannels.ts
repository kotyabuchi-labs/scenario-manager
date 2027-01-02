import { vi } from 'vitest';

import { getSessionChannelTemplate } from '@/app/(main)/sessions/[id]/channelTemplateAdapter';
import { ok } from '@/types/result';

import type {
  CreatedSessionChannels,
  SessionChannelTemplate,
} from '@/app/(main)/sessions/interface';

/** 作成済みのチャンネル */
export const CREATED: CreatedSessionChannels = {
  templateName: 'いつもの卓',
  channelCount: 9,
  isDeleting: false,
  isDeletionFailed: false,
  openChannel: {
    guildId: '900000000000000001',
    channelId: '900000000000000002',
  },
};

/** サーバーから届くチャンネルの状態。選んでいる構成は「シンプル」のまま変わらない */
export const mockChannels = (
  state: Partial<Pick<SessionChannelTemplate, 'isCreating' | 'created'>>,
) =>
  vi.mocked(getSessionChannelTemplate).mockResolvedValue(
    ok({
      templateId: 'simple',
      name: 'シンプル',
      ownerName: null,
      unlinkedUserIds: [],
      isCreating: false,
      created: null,
      ...state,
    }),
  );
