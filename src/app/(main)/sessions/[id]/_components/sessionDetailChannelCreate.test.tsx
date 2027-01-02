import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { getChannelProgressAction, listChannelGuildsAction } from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  CREATOR_ID,
  createDetail,
  holdResponse,
  openSessionDetail,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { err, ok } from '@/types/result';

import type { PropsWithChildren } from 'react';
import type {
  ChannelGuilds,
  CreatedSessionChannels,
  SessionChannelTemplate,
} from '../../interface';
import type { SessionPhase } from '../../sessionPhase';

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

const open = (sessionPhase: SessionPhase = 'RECRUITING') => {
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
    session: createDetail({ sessionPhase }),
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
  vi.mocked(listChannelGuildsAction).mockReset();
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

const OWN = { guildId: '901', guildName: '夜霧卓', canManage: true };
const WEEKEND = { guildId: '902', guildName: '週末の会', canManage: true };
const VISITED = { guildId: '903', guildName: '見学の館', canManage: false };
const INVITE_URL =
  'https://discord.com/oauth2/authorize?client_id=200&scope=bot+applications.commands&permissions=16';

const linked = (...guilds: (typeof OWN)[]) =>
  ok<ChannelGuilds>({
    status: 'linked',
    guilds,
    botInvite: { applicationId: '200', permissions: '16' },
  });

/** 「チャンネルを作成」を押して、作成先のダイアログを開く */
const openDialog = async () => {
  channels({});
  await open();
  const user = userEvent.setup();
  await user.click(section().getByRole('button', { name: 'チャンネルを作成' }));
  const dialog = within(
    await screen.findByRole('dialog', { name: 'チャンネルの作成先' }),
  );
  return { user, dialog };
};
type DialogQueries = Awaited<ReturnType<typeof openDialog>>['dialog'];
const guildRadio = (dialog: DialogQueries, name: string) =>
  dialog.findByRole('radio', { name });
const inviteLink = (dialog: DialogQueries) =>
  dialog.queryByRole('link', {
    name: /^Botをサーバーに追加\s*（新しいタブで開く）$/,
  });

/** ほかの画面（Discord など）へ移ってから戻る */
const returnToPage = () =>
  act(() => window.dispatchEvent(new Event('visibilitychange')));

describe('作成先の選択', () => {
  it(
    'チャンネルをまだ作っていない、終わっていないセッションにだけ「チャンネルを作成」を出す',
    { meta: { criteria: ['sessions.channel-create.open.button'] } },
    async () => {
      const button = () =>
        screen.queryByRole('button', { name: 'チャンネルを作成' });
      for (const phase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const) {
        channels({});
        await open(phase);
        expect(section().getByRole('combobox')).toBeVisible();
        expect(button()).toBeVisible();
      }
      for (const phase of ['COMPLETED', 'CANCELLED'] as const) {
        channels({});
        await open(phase);
        expect(button()).not.toBeInTheDocument();
      }
      for (const [state, badge] of [
        [{ isCreating: true }, '作成中'],
        [{ created: CREATED }, '作成済み'],
      ] as const) {
        vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
        channels(state);
        await open();
        expect(section().getByText(badge)).toBeVisible();
        expect(button()).not.toBeInTheDocument();
      }
    },
  );

  it(
    '自分が参加しているサーバーを並べ、「チャンネルの管理」の権限が無いものは理由を添えて選べなくする',
    { meta: { criteria: ['sessions.channel-create.guild.choices'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND, VISITED),
      );
      const { user, dialog } = await openDialog();
      expect(listChannelGuildsAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
      );
      const visited = await guildRadio(dialog, '見学の館');
      expect(dialog.getAllByRole('radio')).toHaveLength(3);
      expect(visited).toBeDisabled();
      expect(visited).toHaveAccessibleDescription(
        '「チャンネルの管理」権限なし',
      );
      // 2つから選べるときは、間違ったサーバーに作らないように自分で選んでもらう
      const own = await guildRadio(dialog, '夜霧卓');
      expect(own).not.toBeChecked();
      await user.click(own);
      expect(own).toBeChecked();
      await user.click(dialog.getByText('見学の館'));
      expect(own).toBeChecked();
    },
  );

  it(
    '作成できるサーバーが1つだけなら、選んだ状態で開く',
    { meta: { criteria: ['sessions.channel-create.guild.preselected'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(VISITED, WEEKEND),
      );
      const { dialog } = await openDialog();
      expect(await guildRadio(dialog, '週末の会')).toBeChecked();
    },
  );

  it(
    'サーバーが1つも無いと Bot を追加する手順を出し、再読み込みするか戻ってくると取得し直す',
    { meta: { criteria: ['sessions.channel-create.guild.none'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked());
      const { user, dialog } = await openDialog();
      expect(
        await dialog.findByText('作成できるサーバーがありません'),
      ).toBeVisible();
      expect(inviteLink(dialog)).toHaveAttribute('href', INVITE_URL);
      expect(inviteLink(dialog)).toHaveAttribute('target', '_blank');
      expect(dialog.getByText('/setup')).toBeVisible();
      expect(dialog.queryByRole('radio')).not.toBeInTheDocument();

      await user.click(dialog.getByRole('button', { name: '再読み込み' }));
      await waitFor(() =>
        expect(listChannelGuildsAction).toHaveBeenCalledTimes(2),
      );
      expect(dialog.getByText('作成できるサーバーがありません')).toBeVisible();

      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
      returnToPage();
      expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
      expect(
        dialog.queryByText('作成できるサーバーがありません'),
      ).not.toBeInTheDocument();
    },
  );

  it(
    'サーバーが並んでいても「ほかのサーバー」から、Bot を追加する手順を出せる',
    { meta: { criteria: ['sessions.channel-create.guild.other'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
      const { user, dialog } = await openDialog();
      const other = await dialog.findByRole('button', {
        name: 'ほかのサーバー',
      });
      expect(other).toHaveAttribute('aria-expanded', 'false');
      expect(inviteLink(dialog)).not.toBeInTheDocument();

      await user.click(other);
      expect(other).toHaveAttribute('aria-expanded', 'true');
      expect(inviteLink(dialog)).toHaveAttribute('href', INVITE_URL);
      expect(dialog.getByText('/setup')).toBeVisible();

      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND),
      );
      await user.click(dialog.getByRole('button', { name: '再読み込み' }));
      expect(await guildRadio(dialog, '週末の会')).toBeEnabled();
    },
  );

  it(
    '主催者が Discord を連携していないと、アプリ設定の「Discord連携」へ移る操作を出す',
    { meta: { criteria: ['sessions.channel-create.guild.unlinked'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        ok({ status: 'unlinked' }),
      );
      const { dialog } = await openDialog();
      expect(
        await dialog.findByText('Discordを連携していません'),
      ).toBeVisible();
      expect(
        dialog.getByRole('link', { name: 'アプリ設定で連携' }),
      ).toHaveAttribute('href', '/settings#discord');
      expect(dialog.queryByRole('radio')).not.toBeInTheDocument();
    },
  );

  it(
    '取得に失敗すると、サーバーが無いときとは別の文と「再試行」を出し、押すと取得し直す',
    {
      meta: {
        criteria: ['sessions.channel-create.error.guilds'],
        commonEvidence: ['session-channel-guilds-retry'],
      },
    },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        err({ message: '内部の事情' }),
      );
      const { user, dialog } = await openDialog();
      const message = await dialog.findByRole('alert');
      expect(message).toHaveTextContent(/^サーバーを取得できませんでした$/);
      expect(
        dialog.queryByText('作成できるサーバーがありません'),
      ).not.toBeInTheDocument();

      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
      await user.click(dialog.getByRole('button', { name: '再試行' }));
      const guild = await guildRadio(dialog, '夜霧卓');
      expect(guild).toBeChecked();
      expect(message).not.toBeInTheDocument();
      // 押したボタンが無くなっても、フォーカスはダイアログの中に残る
      expect(guild).toHaveFocus();
    },
  );

  it.each([
    [
      'ログインが切れた',
      async () =>
        err({
          reason: 'unauthenticated' as const,
          message: 'ログインが必要です',
        }),
      'サーバーを取得できませんでした。ログインが必要です',
    ],
    [
      '返事が届かない',
      () => Promise.reject(new Error('内部の事情')),
      'サーバーを取得できませんでした',
    ],
  ])('%sときも、取得できなかったことを知らせる', async (_, fail, message) => {
    vi.mocked(listChannelGuildsAction).mockImplementation(fail);
    const { dialog } = await openDialog();
    expect(await dialog.findByText(message)).toBeVisible();
    expect(dialog.getByRole('button', { name: '再試行' })).toBeVisible();
  });

  it(
    '取得し直しに失敗しても、並んでいるサーバーと選んだものを残し、失敗を知らせる',
    { meta: { commonEvidence: ['session-channel-guilds-reload-failed'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND),
      );
      const { user, dialog } = await openDialog();
      await user.click(await guildRadio(dialog, '週末の会'));
      await user.click(dialog.getByRole('button', { name: 'ほかのサーバー' }));
      vi.mocked(listChannelGuildsAction).mockRejectedValue(
        new Error('内部の事情'),
      );
      await user.click(dialog.getByRole('button', { name: '再読み込み' }));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^サーバーを取得できませんでした$/,
      );
      expect(await guildRadio(dialog, '週末の会')).toBeChecked();

      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND),
      );
      returnToPage();
      await waitFor(() =>
        expect(dialog.queryByRole('alert')).not.toBeInTheDocument(),
      );
    },
  );

  it(
    'サーバーが無いときの「再読み込み」に失敗しても、手順を残して失敗を知らせる',
    {
      meta: { commonEvidence: ['session-channel-guilds-empty-reload-failed'] },
    },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked());
      const { user, dialog } = await openDialog();
      const reload = await dialog.findByRole('button', { name: '再読み込み' });
      vi.mocked(listChannelGuildsAction).mockRejectedValue(
        new Error('内部の事情'),
      );
      await user.click(reload);
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^サーバーを取得できませんでした$/,
      );
      expect(inviteLink(dialog)).toBeVisible();
    },
  );

  it('「キャンセル」で閉じ、開き直すと選び直しから始まる', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    const { user, dialog } = await openDialog();
    await user.click(await guildRadio(dialog, '週末の会'));
    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const button = section().getByRole('button', { name: 'チャンネルを作成' });
    expect(button).toHaveFocus();
    await user.click(button);
    expect(
      await screen.findByRole('radio', { name: '週末の会' }),
    ).not.toBeChecked();
  });

  it('もう一度失敗するまで、失敗の表示と「再試行」を残し、失敗するたびに知らせる', async () => {
    vi.mocked(listChannelGuildsAction).mockRejectedValue(new Error('通信断'));
    const { user, dialog } = await openDialog();
    const first = await dialog.findByRole('alert');
    const { respond } = holdResponse(listChannelGuildsAction);
    const retry = dialog.getByRole('button', { name: '再試行' });
    await user.click(retry);
    expect(first).toBeVisible();
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute('aria-disabled', 'true');

    await respond(err({ message: '内部の事情' }));
    // 文が同じでも読み上げられるように、出し直す
    await waitFor(() => expect(first).not.toBeInTheDocument());
    expect(dialog.getByRole('alert')).toHaveTextContent(
      /^サーバーを取得できませんでした$/,
    );
  });

  it('開き直すたびに取得し直し、前の一覧は出さない', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    const { user, dialog } = await openDialog();
    await guildRadio(dialog, '夜霧卓');
    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    vi.mocked(listChannelGuildsAction).mockReturnValue(new Promise(() => {}));
    await user.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    expect(await screen.findByText('サーバーを読み込んでいます')).toBeVisible();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('取得し直して候補が増えても、選んでいたサーバーは変わらない', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
    const { dialog } = await openDialog();
    expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    returnToPage();
    expect(await guildRadio(dialog, '週末の会')).not.toBeChecked();
    expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
  });

  it('選んだサーバーに作れなくなったら選択を外し、ほかのサーバーには移さない', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    const { user, dialog } = await openDialog();
    await user.click(await guildRadio(dialog, '夜霧卓'));
    vi.mocked(listChannelGuildsAction).mockResolvedValue(
      linked({ ...OWN, canManage: false }, WEEKEND),
    );
    returnToPage();
    await waitFor(async () =>
      expect(await guildRadio(dialog, '夜霧卓')).toBeDisabled(),
    );
    expect(
      dialog.queryByRole('radio', { checked: true }),
    ).not.toBeInTheDocument();
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    returnToPage();
    await waitFor(async () =>
      expect(await guildRadio(dialog, '夜霧卓')).toBeEnabled(),
    );
    expect(
      dialog.queryByRole('radio', { checked: true }),
    ).not.toBeInTheDocument();
  });

  it('取得の結果を、読み上げの領域で知らせる', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked());
    const { user, dialog } = await openDialog();
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent(
        '作成できるサーバーがありません',
      ),
    );
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    await user.click(dialog.getByRole('button', { name: '再読み込み' }));
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent('サーバー2件'),
    );
    expect(await guildRadio(dialog, '夜霧卓')).toHaveFocus();
  });
});
