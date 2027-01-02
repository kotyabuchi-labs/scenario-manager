import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { getChannelProgressAction } from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  CREATOR_ID,
  createDetail,
  openSessionDetail,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { ok } from '@/types/result';

import type { PropsWithChildren } from 'react';
import type {
  CreatedSessionChannels,
  SessionChannelTemplate,
} from '../../interface';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../channelTemplateAdapter', () => ({
  getSessionChannelTemplate: vi.fn(),
}));
vi.mock('@/app/(main)/settings/channel-templates/adapter', () => ({
  getOwnChannelTemplates: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

vi.setConfig({ testTimeout: 15_000 });

const SECTION = 'Discordのチャンネル';
const CHANNEL_URL =
  'https://discord.com/channels/900000000000000001/900000000000000002';
const CREATED: CreatedSessionChannels = {
  templateName: 'いつもの卓',
  channelCount: 9,
  isDeleting: false,
  isDeletionFailed: false,
  openChannel: {
    guildId: '900000000000000001',
    channelId: '900000000000000002',
  },
};

/** サーバーから届くチャンネルの状態 */
const channels = (
  state: Partial<Pick<SessionChannelTemplate, 'isCreating' | 'created'>>,
) =>
  vi.mocked(getSessionChannelTemplate).mockResolvedValue(
    ok({
      templateId: 'simple',
      name: 'いつもの卓',
      ownerName: null,
      unlinkedUserIds: [],
      isCreating: false,
      created: null,
      ...state,
    }),
  );

const open = () => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryWrapper>
      <AuthPromptProvider>{children}</AuthPromptProvider>
    </QueryWrapper>
  );
  return openSessionDetail({
    viewerId: CREATOR_ID,
    session: createDetail({ sessionPhase: 'RECRUITING' }),
    Wrapper,
  });
};

const section = () => region(SECTION);
const openLink = () =>
  section().queryByRole('link', {
    name: /^Discordで開く\s*（新しいタブで開く）$/,
  });

beforeEach(() => {
  refresh.mockReset();
  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok([]));
  vi.mocked(getChannelProgressAction).mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('チャンネルを作っている途中と、作ったあと', () => {
  it(
    '作成中は構成を選ぶ欄の代わりに「作成中」の札を出し、終わると再読み込みせずに「作成済み」に変わる',
    { meta: { criteria: ['sessions.channel-create.progress.other-screen'] } },
    async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      channels({ isCreating: true });
      vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
      const { refresh: receive } = await open();
      expect(section().getByText('作成中')).toBeVisible();
      expect(section().getByText('いつもの卓')).toBeVisible();
      expect(section().queryByRole('combobox')).not.toBeInTheDocument();
      expect(section().queryByRole('button')).not.toBeInTheDocument();
      expect(openLink()).not.toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(getChannelProgressAction).toHaveBeenCalledWith(
        mockSession.gameSessionId,
      );
      expect(refresh).not.toHaveBeenCalled();

      channels({ created: CREATED });
      vi.mocked(getChannelProgressAction).mockResolvedValue(ok('created'));
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(refresh).toHaveBeenCalledOnce();
      await receive({});
      expect(section().getByText('作成済み')).toBeVisible();
      expect(section().queryByText('作成中')).not.toBeInTheDocument();
    },
  );

  it(
    '作成済みなら「Discordで開く」が、最初のテキストチャンネルを新しいタブで開く',
    { meta: { criteria: ['sessions.channel-create.done.open-discord'] } },
    async () => {
      channels({ created: CREATED });
      await open();
      expect(openLink()).toHaveAttribute('href', CHANNEL_URL);
      expect(openLink()).toHaveAttribute('target', '_blank');
      expect(openLink()).toHaveAttribute('rel', 'noopener noreferrer');
    },
  );

  it.each([
    ['削除中', { isDeleting: true }],
    ['一部が残ったとき', { isDeletionFailed: true }],
    ['テキストチャンネルが無いとき', { openChannel: null }],
  ])('%sは「Discordで開く」を出さない', async (_, state) => {
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('deleting'));
    channels({ created: { ...CREATED, ...state } });
    await open();
    expect(section().getByText('いつもの卓')).toBeVisible();
    expect(section().queryByText('Discordで開く')).not.toBeInTheDocument();
  });
});
