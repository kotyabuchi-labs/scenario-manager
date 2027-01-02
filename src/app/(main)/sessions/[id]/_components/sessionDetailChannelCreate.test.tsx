import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  checkBotPermissionsAction,
  createSessionChannelsAction,
  findMissingMembersAction,
  getChannelProgressAction,
  listChannelGuildsAction,
} from '../actions';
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

const INVITE = { applicationId: '200', permissions: '16' };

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

const scrollIntoView = vi.fn();
const originalScrollIntoView = Element.prototype.scrollIntoView;

beforeEach(() => {
  refresh.mockReset();
  // jsdom には無い
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockReset();
  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok([]));
  vi.mocked(getChannelProgressAction).mockReset();
  vi.mocked(listChannelGuildsAction).mockReset();
  vi.mocked(createSessionChannelsAction).mockReset();
  vi.mocked(findMissingMembersAction)
    .mockReset()
    .mockResolvedValue(ok({ notInGuild: [], notLinked: [] }));
  vi.mocked(checkBotPermissionsAction)
    .mockReset()
    .mockResolvedValue(ok({ missing: [], botInvite: INVITE }));
});
afterEach(() => {
  Element.prototype.scrollIntoView = originalScrollIntoView;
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
    botInvite: INVITE,
  });

/** 「チャンネルを作成」を押して、作成先のダイアログを開く */
const openDialog = async () => {
  channels({});
  const { refresh: receive } = await open();
  const user = userEvent.setup();
  await user.click(section().getByRole('button', { name: 'チャンネルを作成' }));
  const dialog = within(
    await screen.findByRole('dialog', { name: 'チャンネルの作成先' }),
  );
  return { user, dialog, receive };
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
    const [status] = dialog.getAllByRole('status');
    await waitFor(() =>
      expect(status).toHaveTextContent('作成できるサーバーがありません'),
    );
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    await user.click(dialog.getByRole('button', { name: '再読み込み' }));
    await waitFor(() => expect(status).toHaveTextContent('サーバー2件'));
    expect(await guildRadio(dialog, '夜霧卓')).toHaveFocus();
  });
});

const createButton = (dialog: DialogQueries) =>
  dialog.findByRole('button', { name: '作成' });
const shortOf = (...missing: string[]) => ok({ missing, botInvite: INVITE });
const permissionNames = (dialog: DialogQueries) =>
  within(dialog.getByRole('list', { name: 'Botに足りない権限' }))
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent);
const REJECTED = {
  message: 'Botの権限が足りず、チャンネルを作成できませんでした',
  botPermissions: { missing: ['ロールの管理', '接続'], botInvite: INVITE },
};
const PERMISSION_URL = `${INVITE_URL}&guild_id=${OWN.guildId}&disable_guild_select=true`;
const permissionLink = (container: DialogQueries) =>
  container.getByRole('link', {
    name: /^Botの権限を追加\s*（新しいタブで開く）$/,
  });
const expectClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('Bot の権限の事前の確認', () => {
  it(
    'サーバーを選ぶと、足りない権限と、そのサーバーの Bot に追加するリンクを出し、「作成」を押せなくする',
    { meta: { criteria: ['sessions.channel-create.bot-permissions.missing'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
      vi.mocked(checkBotPermissionsAction).mockResolvedValue(
        shortOf('ロールの管理', '接続'),
      );
      // 1つだけなので、最初から選ばれている
      const { user, dialog } = await openDialog();
      expect(await dialog.findByText('Botの権限が足りません')).toBeVisible();
      expect(checkBotPermissionsAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        OWN.guildId,
      );
      expect(permissionNames(dialog)).toEqual(['ロールの管理', '接続']);
      const link = dialog.getByRole('link', {
        name: /^Botの権限を追加\s*（新しいタブで開く）$/,
      });
      expect(link).toHaveAttribute(
        'href',
        `${INVITE_URL}&guild_id=${OWN.guildId}&disable_guild_select=true`,
      );
      expect(link).toHaveAttribute('target', '_blank');

      const button = await createButton(dialog);
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await user.click(button);
      expect(createSessionChannelsAction).not.toHaveBeenCalled();
    },
  );

  it(
    '確かめている間もほかのサーバーに選び直せ、先の返事が後から届いても出さない',
    {
      meta: { criteria: ['sessions.channel-create.bot-permissions.checking'] },
    },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND),
      );
      const { user, dialog } = await openDialog();
      await guildRadio(dialog, '夜霧卓');
      // まだ選んでいない
      expect(await createButton(dialog)).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      const own = holdResponse(checkBotPermissionsAction);
      await user.click(await guildRadio(dialog, '夜霧卓'));
      const button = await dialog.findByRole('button', {
        name: /Botの権限を確認中/,
      });
      await user.click(button);
      expect(createSessionChannelsAction).not.toHaveBeenCalled();

      const weekend = holdResponse(checkBotPermissionsAction);
      await user.click(await guildRadio(dialog, '週末の会'));
      expect(checkBotPermissionsAction).toHaveBeenLastCalledWith(
        mockSession.gameSessionId,
        WEEKEND.guildId,
      );
      await own.respond(shortOf('接続'));
      expect(button).toHaveAccessibleName(/Botの権限を確認中/);
      expect(dialog.queryByText('接続')).not.toBeInTheDocument();
      await weekend.respond(shortOf('発言'));
      expect(await dialog.findByText('Botの権限が足りません')).toBeVisible();
      expect(permissionNames(dialog)).toEqual(['発言']);
    },
  );

  it(
    '権限を追加して戻ると確かめ直し、残りだけを出し、そろえば「作成」を押せる',
    { meta: { criteria: ['sessions.channel-create.bot-permissions.recheck'] } },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(
        linked(OWN, WEEKEND),
      );
      vi.mocked(checkBotPermissionsAction).mockResolvedValue(
        shortOf('ロールの管理', '接続'),
      );
      const { user, dialog } = await openDialog();
      await user.click(await guildRadio(dialog, '週末の会'));
      expect(await dialog.findByText('Botの権限が足りません')).toBeVisible();

      const again = holdResponse(checkBotPermissionsAction);
      returnToPage();
      // 確かめ直している間も、前の結果は消さない
      expect(
        await dialog.findByRole('button', { name: /Botの権限を確認中/ }),
      ).toBeVisible();
      expect(permissionNames(dialog)).toEqual(['ロールの管理', '接続']);
      await again.respond(shortOf('接続'));
      expect(
        await dialog.findByText('Botの権限がまだ足りません'),
      ).toBeVisible();
      expect(permissionNames(dialog)).toEqual(['接続']);

      act(() => dialog.getByRole('link', { name: /^Botの権限を追加/ }).focus());
      vi.mocked(checkBotPermissionsAction).mockResolvedValue(shortOf());
      returnToPage();
      await waitFor(async () =>
        expect(await createButton(dialog)).not.toHaveAttribute('aria-disabled'),
      );
      expect(
        dialog.queryByText('Botの権限がまだ足りません'),
      ).not.toBeInTheDocument();
      const selected = await guildRadio(dialog, '週末の会');
      expect(selected).toBeChecked();
      expect(dialog.getByText('Botの権限がそろいました')).toBeInTheDocument();
      // 押したリンクが無くなっても、フォーカスはダイアログの中に残る
      expect(selected).toHaveFocus();
    },
  );

  it(
    '権限を確かめられなければ「作成」を押せる',
    {
      meta: {
        criteria: ['sessions.channel-create.bot-permissions.unknown'],
      },
    },
    async () => {
      vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
      vi.mocked(createSessionChannelsAction).mockResolvedValue(ok(undefined));
      for (const fail of [
        async () => err({ message: '内部の事情' }),
        () => Promise.reject(new Error('通信断')),
      ]) {
        vi.mocked(createSessionChannelsAction).mockClear();
        vi.mocked(checkBotPermissionsAction).mockImplementation(fail);
        const { user, dialog } = await openDialog();
        const button = await createButton(dialog);
        await waitFor(() =>
          expect(button).not.toHaveAttribute('aria-disabled'),
        );
        expect(dialog.queryByText(/権限が/)).not.toBeInTheDocument();
        await user.click(button);
        expect(createSessionChannelsAction).toHaveBeenCalledExactlyOnceWith(
          mockSession.gameSessionId,
          OWN.guildId,
        );
        await expectClosed();
      }
    },
  );
});

/** 作成先を選び、「作成」を押せるところまで進める */
const openReady = async () => {
  vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
  const { user, dialog, receive } = await openDialog();
  const button = await createButton(dialog);
  await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
  return { user, dialog, button, receive };
};

describe('入れない人の確認', () => {
  const peopleIn = (name: string) =>
    screen
      .getAllByRole('list', { name })
      .flatMap((list) => within(list).getAllByRole('listitem'))
      .map((person) => within(person).getByText(/..+/).textContent);
  const askToProceed = async () => {
    vi.mocked(findMissingMembersAction).mockResolvedValue(
      ok({ notInGuild: ['ミナト', 'しおり'], notLinked: ['灯台守'] }),
    );
    const ready = await openReady();
    await ready.user.click(ready.button);
    await screen.findByRole('dialog', { name: 'まだ入れない人が3人います' });
    return ready;
  };

  it(
    '入れない人がいると、「作成」を押しても作らず、サーバーに未参加の人とDiscord未連携の人に分けて名前を出す',
    { meta: { criteria: ['sessions.channel-create.submit.missing'] } },
    async () => {
      const { dialog } = await askToProceed();
      expect(findMissingMembersAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        OWN.guildId,
      );
      expect(peopleIn('夜霧卓に未参加')).toEqual(['ミナト', 'しおり']);
      expect(peopleIn('Discord未連携')).toEqual(['灯台守']);
      expect(dialog.queryByRole('radio')).not.toBeInTheDocument();
      expect(createSessionChannelsAction).not.toHaveBeenCalled();
    },
  );

  it('片方だけなら、いない方の見出しは出さない', async () => {
    vi.mocked(findMissingMembersAction).mockResolvedValue(
      ok({ notInGuild: [], notLinked: ['灯台守'] }),
    );
    const { user, button } = await openReady();
    await user.click(button);
    await screen.findByRole('dialog', { name: 'まだ入れない人が1人います' });
    expect(peopleIn('Discord未連携')).toEqual(['灯台守']);
    expect(screen.queryByText(/に未参加$/)).not.toBeInTheDocument();
  });

  it(
    '「このまま作成」を押すと、確かめ直さずに選んだサーバーに作る',
    {
      meta: {
        criteria: ['sessions.channel-create.submit.proceed'],
        commonEvidence: ['session-channel-proceed-pending'],
      },
    },
    async () => {
      const { user, dialog } = await askToProceed();
      const { respond } = holdResponse(createSessionChannelsAction);
      await user.click(dialog.getByRole('button', { name: 'このまま作成' }));
      expect(createSessionChannelsAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        OWN.guildId,
      );
      expect(findMissingMembersAction).toHaveBeenCalledOnce();
      await user.click(dialog.getByRole('button', { name: /作成中/ }));
      expect(createSessionChannelsAction).toHaveBeenCalledOnce();
      expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
      await respond(ok(undefined));
      await expectClosed();
    },
  );

  it(
    '「このまま作成」が失敗すると、選んだサーバーを残して作成先の選択で知らせ、もう一度頼める',
    { meta: { commonEvidence: ['session-channel-proceed-failed'] } },
    async () => {
      vi.mocked(createSessionChannelsAction).mockResolvedValue(
        err({ message: 'チャンネルを作成できませんでした' }),
      );
      const { user, dialog } = await askToProceed();
      await user.click(dialog.getByRole('button', { name: 'このまま作成' }));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^チャンネルを作成できませんでした$/,
      );
      expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
      expect(await createButton(dialog)).not.toHaveAttribute('aria-disabled');
    },
  );

  it(
    '「このまま作成」の返事が届かないと、作成中のまま裏で結果を読んでから失敗を知らせる',
    { meta: { commonEvidence: ['session-channel-proceed-answer-lost'] } },
    async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.mocked(createSessionChannelsAction).mockRejectedValue(
        new Error('通信断'),
      );
      vi.mocked(getChannelProgressAction).mockResolvedValue(ok('none'));
      const { dialog } = await askToProceed();
      fireEvent.click(dialog.getByRole('button', { name: 'このまま作成' }));
      await act(() => vi.advanceTimersByTimeAsync(4_000));
      expect(dialog.getByRole('button', { name: /作成中/ })).toBeVisible();
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^チャンネルを作成できませんでした$/,
      );
      expect(await createButton(dialog)).not.toHaveAttribute('aria-disabled');
    },
  );

  it(
    '「このまま作成」でログインが切れていたら案内を開き、未登録ならその理由を出す',
    { meta: { commonEvidence: ['session-channel-proceed-login'] } },
    async () => {
      vi.mocked(createSessionChannelsAction)
        .mockResolvedValueOnce(
          err({ reason: 'unregistered', message: '登録が必要です' }),
        )
        .mockResolvedValueOnce(
          err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
        );
      const { user, dialog } = await askToProceed();
      await user.click(dialog.getByRole('button', { name: 'このまま作成' }));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        'チャンネルを作成できませんでした。登録が必要です',
      );
      await user.click(await createButton(dialog));
      await user.click(
        await dialog.findByRole('button', { name: 'このまま作成' }),
      );
      expect(
        await screen.findByRole('dialog', { name: /ログイン/ }),
      ).toHaveTextContent('チャンネルを作成できませんでした');
    },
  );

  it(
    '「戻る」を押すと、作らずに、選んだサーバーのまま作成先の選択に戻る',
    { meta: { criteria: ['sessions.channel-create.submit.back'] } },
    async () => {
      const { user, dialog } = await askToProceed();
      await user.click(dialog.getByRole('button', { name: '戻る' }));
      await screen.findByRole('dialog', { name: 'チャンネルの作成先' });
      const selected = await guildRadio(dialog, '夜霧卓');
      expect(selected).toBeChecked();
      // 押したボタンが無くなっても、フォーカスはダイアログの中に残る
      expect(selected).toHaveFocus();
      expect(createSessionChannelsAction).not.toHaveBeenCalled();

      // もう一度押すと、確かめ直す
      await user.click(await createButton(dialog));
      expect(findMissingMembersAction).toHaveBeenCalledTimes(2);
    },
  );

  it(
    '確かめる間は「参加者を確認中」、作る間は「作成中」と出し、もう一度押しても重ねて頼まない',
    { meta: { criteria: ['sessions.channel-create.progress.shown'] } },
    async () => {
      const { user, dialog, button } = await openReady();
      const check = holdResponse(findMissingMembersAction);
      const creation = holdResponse(createSessionChannelsAction);
      await user.click(button);
      expect(button).toHaveAccessibleName(/参加者を確認中/);
      expect(
        dialog.getByRole('button', { name: 'ほかのサーバー' }),
      ).toBeDisabled();
      await user.click(button);
      expect(findMissingMembersAction).toHaveBeenCalledOnce();
      expect(createSessionChannelsAction).not.toHaveBeenCalled();

      await check.respond(ok({ notInGuild: [], notLinked: [] }));
      await waitFor(() => expect(button).toHaveAccessibleName(/作成中/));
      await user.click(button);
      expect(createSessionChannelsAction).toHaveBeenCalledOnce();
      await creation.respond(ok(undefined));
      await expectClosed();
    },
  );

  it('確かめている途中で「キャンセル」を押すと、全員が入れると分かっても作らない', async () => {
    const { user, dialog, button } = await openReady();
    const { respond } = holdResponse(findMissingMembersAction);
    await user.click(button);
    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await expectClosed();
    await respond(ok({ notInGuild: [], notLinked: [] }));
    expect(createSessionChannelsAction).not.toHaveBeenCalled();

    await user.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'チャンネルの作成先' }),
    ).toBeVisible();
    expect(
      await screen.findByRole('button', { name: '作成' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('入れない人を見て閉じ、開き直すと、作成先の選択から始まる', async () => {
    const { user } = await askToProceed();
    await user.keyboard('{Escape}');
    await expectClosed();
    await user.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'チャンネルの作成先' }),
    ).toBeVisible();
  });

  it(
    '確かめられなければ作らずに失敗を知らせ、もう一度「作成」を押せる',
    { meta: { commonEvidence: ['session-channel-members-screen'] } },
    async () => {
      vi.mocked(findMissingMembersAction)
        .mockResolvedValueOnce(
          err({ message: 'チャンネルを作成できませんでした' }),
        )
        .mockRejectedValueOnce(new Error('通信断'))
        .mockResolvedValueOnce(
          err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
        );
      const { user, dialog, button } = await openReady();
      for (let count = 0; count < 2; count += 1) {
        await user.click(button);
        expect(await dialog.findByRole('alert')).toHaveTextContent(
          /^チャンネルを作成できませんでした$/,
        );
        expect(button).toHaveAccessibleName('作成');
        expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();
      }
      await user.click(button);
      expect(
        await screen.findByRole('dialog', { name: /ログイン/ }),
      ).toHaveTextContent('チャンネルを作成できませんでした');
      expect(createSessionChannelsAction).not.toHaveBeenCalled();
    },
  );
});

describe('ダイアログを閉じたあと', () => {
  const closeWhileCreating = async () => {
    const ready = await openReady();
    const { respond } = holdResponse(createSessionChannelsAction);
    await ready.user.click(ready.button);
    await waitFor(() => expect(ready.button).toHaveAccessibleName(/作成中/));
    await ready.user.click(
      within(ready.button.parentElement ?? ready.button).getByRole('button', {
        name: '閉じる',
      }),
    );
    await expectClosed();
    return { ...ready, respond };
  };
  const expectSelectable = () =>
    expect(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    ).toBeVisible();

  it(
    '作成中に閉じても作成は続き、構成を選ぶ欄の代わりに「作成中」の札を出す',
    { meta: { criteria: ['sessions.channel-create.progress.close'] } },
    async () => {
      const { respond, receive } = await closeWhileCreating();
      expect(section().getByText('作成中')).toBeVisible();
      expect(section().getByText('シンプル')).toBeVisible();
      expect(section().queryByRole('combobox')).not.toBeInTheDocument();
      expect(section().queryByRole('button')).not.toBeInTheDocument();
      expect(section().getByRole('heading', { name: SECTION })).toHaveFocus();

      channels({ created: CREATED });
      await respond(ok(undefined));
      await receive({});
      expect(section().getByText('作成済み')).toBeVisible();
      expect(
        section().getByText('チャンネルを作成しました'),
      ).toBeInTheDocument();
    },
  );

  it(
    '閉じたあとに失敗すると、構成を選ぶ欄に戻し、次に「チャンネルを作成」を押すまで失敗を出す',
    {
      meta: { criteria: ['sessions.channel-create.error.failed-after-close'] },
    },
    async () => {
      const { user, respond } = await closeWhileCreating();
      expect(section().queryByText(/できませんでした/)).not.toBeInTheDocument();
      await respond(err({ message: 'チャンネルを作成できませんでした' }));
      expectSelectable();
      expect(section().getByRole('combobox')).toBeVisible();
      expect(section().getByRole('alert')).toHaveTextContent(
        /^チャンネルを作成できませんでした$/,
      );

      await user.click(
        section().getByRole('button', { name: 'チャンネルを作成' }),
      );
      await screen.findByRole('radio', { name: '夜霧卓' });
      expect(
        screen.queryByText('チャンネルを作成できませんでした'),
      ).not.toBeInTheDocument();
    },
  );

  it('閉じたあとに権限が足りずに失敗すると、足りない権限と追加のリンクも出す', async () => {
    const { respond } = await closeWhileCreating();
    await respond(err(REJECTED));
    const alert = within(section().getByRole('alert'));
    expect(alert.getByText(REJECTED.message)).toBeVisible();
    expect(
      alert.getAllByRole('listitem').map(({ textContent }) => textContent),
    ).toEqual(['ロールの管理', '接続']);
    expect(permissionLink(alert)).toHaveAttribute('href', PERMISSION_URL);
  });

  it('作成中だった画面で作成が止まると、作成できなかったことを知らせる', async () => {
    channels({ isCreating: true });
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
    const { refresh: receive } = await open();
    // 取得できない間を挟んでも、止まったことが分かる
    vi.mocked(getSessionChannelTemplate).mockResolvedValue(
      err(new Error('取得できませんでした')),
    );
    await receive({});
    channels({});
    await receive({});
    expectSelectable();
    expect(section().getByRole('alert')).toHaveTextContent(
      /^チャンネルを作成できませんでした$/,
    );
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
    await userEvent.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await expectClosed();
    expect(section().getByRole('alert')).toBeEmptyDOMElement();
  });

  it('ほかの画面で頼まれた作成が終わると、作成したことを読み上げる', async () => {
    channels({ isCreating: true });
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
    const { refresh: receive } = await open();
    expect(
      section().queryByText('チャンネルを作成しました'),
    ).not.toBeInTheDocument();
    channels({ created: CREATED });
    await receive({});
    expect(section().getByText('チャンネルを作成しました')).toBeInTheDocument();
  });

  it('作成が終わったあとに削除が止まると、作成したことではなく、残ったものを知らせる', async () => {
    channels({ isCreating: true });
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
    const { refresh: receive } = await open();
    channels({ created: CREATED });
    await receive({});
    expect(section().getByText('チャンネルを作成しました')).toBeInTheDocument();
    channels({ created: { ...CREATED, isDeletionFailed: true } });
    await receive({});
    expect(section().getByRole('status')).toHaveTextContent(
      '9個のチャンネルを削除できませんでした。',
    );
    expect(
      section().queryByText('チャンネルを作成しました'),
    ).not.toBeInTheDocument();
  });

  it('消したあとに作成先の選択から作り始めるまでは「削除しました」を残し、作り始めたら失敗しても戻さない', async () => {
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('deleting'));
    channels({ created: { ...CREATED, isDeleting: true } });
    const { refresh: receive } = await open();
    channels({});
    await receive({});
    const deleted = () => screen.queryByText(/^チャンネルを削除しました/);
    expect(deleted()).toBeInTheDocument();

    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN));
    vi.mocked(findMissingMembersAction).mockResolvedValue(
      ok({ notInGuild: ['あおい'], notLinked: [] }),
    );
    vi.mocked(createSessionChannelsAction).mockResolvedValue(
      err({ message: 'チャンネルを作成できませんでした' }),
    );
    const user = userEvent.setup();
    await user.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('radio', { name: '夜霧卓' }));
    await user.click(await createButton(dialog));
    await dialog.findByRole('button', { name: 'このまま作成' });
    expect(deleted()).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'このまま作成' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'チャンネルを作成できませんでした',
    );
    expect(deleted()).not.toBeInTheDocument();
  });

  it('消したあとの作成が失敗しても、「削除しました」には戻さない', async () => {
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('deleting'));
    channels({ created: { ...CREATED, isDeleting: true } });
    const { refresh: receive } = await open();
    channels({});
    await receive({});
    expect(section().getByText(/^チャンネルを削除しました/)).toBeVisible();
    channels({ isCreating: true });
    await receive({});
    channels({});
    await receive({});
    expect(
      section().queryByText(/^チャンネルを削除しました/),
    ).not.toBeInTheDocument();
    expect(section().getByRole('alert')).toHaveTextContent(
      'チャンネルを作成できませんでした',
    );
  });
});

describe('作成', () => {
  it(
    '権限が足りずに失敗すると、足りない権限と追加のリンクを出したまま「作成」を押せ、戻ると確かめた結果に置き換える',
    {
      meta: { criteria: ['sessions.channel-create.error.bot-permissions'] },
    },
    async () => {
      vi.mocked(createSessionChannelsAction).mockResolvedValue(err(REJECTED));
      const { user, dialog, button } = await openReady();
      await user.click(button);
      expect(await dialog.findByText(REJECTED.message)).toBeVisible();
      // サーバーが多いと一覧の下に隠れるので、見えるところまで動かす
      expect(scrollIntoView.mock.contexts.at(-1)).toHaveTextContent(
        REJECTED.message,
      );
      expect(permissionNames(dialog)).toEqual(['ロールの管理', '接続']);
      expect(permissionLink(dialog)).toHaveAttribute('href', PERMISSION_URL);
      await user.click(button);
      await waitFor(() =>
        expect(createSessionChannelsAction).toHaveBeenCalledTimes(2),
      );
      expect(await dialog.findByText(REJECTED.message)).toBeVisible();

      // 確かめ直せなければ、失敗を残す
      vi.mocked(checkBotPermissionsAction).mockRejectedValueOnce(
        new Error('通信断'),
      );
      await returnToPage();
      await waitFor(() =>
        expect(checkBotPermissionsAction).toHaveBeenCalledTimes(2),
      );
      await waitFor(() =>
        expect(dialog.queryByText('Botの権限を確認中')).not.toBeInTheDocument(),
      );
      expect(await createButton(dialog)).not.toHaveAttribute('aria-disabled');
      expect(dialog.getByText(REJECTED.message)).toBeVisible();

      vi.mocked(checkBotPermissionsAction).mockResolvedValue(shortOf('接続'));
      await returnToPage();
      expect(
        await dialog.findByText('Botの権限がまだ足りません'),
      ).toBeVisible();
      expect(permissionNames(dialog)).toEqual(['接続']);
      expect(dialog.queryByText(REJECTED.message)).not.toBeInTheDocument();
      expect(await createButton(dialog)).toHaveAttribute(
        'aria-disabled',
        'true',
      );

      vi.mocked(checkBotPermissionsAction).mockResolvedValue(shortOf());
      await returnToPage();
      await waitFor(() =>
        expect(
          dialog.queryByText('Botの権限がまだ足りません'),
        ).not.toBeInTheDocument(),
      );
      expect(await createButton(dialog)).not.toHaveAttribute('aria-disabled');
      const completed = 'Botの権限がそろいました';
      expect(dialog.getByText(completed)).toBeInTheDocument();

      // そろったと分かったあとに断られたら、そろったとは言わない
      await user.click(await createButton(dialog));
      expect(await dialog.findByText(REJECTED.message)).toBeVisible();
      expect(dialog.queryByText(completed)).not.toBeInTheDocument();
    },
  );

  it(
    '「作成」を押すと選んだサーバーに作り、ダイアログが閉じて「作成済み」と「Discordで開く」に変わる',
    {
      meta: {
        criteria: ['sessions.channel-create.submit.created'],
        commonEvidence: ['session-channel-creation-pending'],
      },
    },
    async () => {
      const { user, dialog, button, receive } = await openReady();
      const { respond } = holdResponse(createSessionChannelsAction);
      await user.click(button);
      expect(createSessionChannelsAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        OWN.guildId,
      );
      expect(button).toHaveAccessibleName(/作成中/);
      await user.click(button);
      expect(createSessionChannelsAction).toHaveBeenCalledOnce();
      // 作っている間は選び直せない
      expect(
        dialog.getByRole('button', { name: 'ほかのサーバー' }),
      ).toBeDisabled();

      channels({ created: CREATED });
      await respond(ok(undefined));
      await receive({});
      await expectClosed();
      expect(section().getByText('作成済み')).toBeVisible();
      expect(openLink()).toHaveAttribute('href', CHANNEL_URL);
    },
  );

  it(
    '作成に失敗すると、選んだサーバーを残して知らせ、もう一度「作成」を押せる',
    {
      meta: {
        criteria: ['sessions.channel-create.error.failed'],
        commonEvidence: ['session-channel-creation-screen'],
      },
    },
    async () => {
      vi.mocked(createSessionChannelsAction).mockResolvedValue(
        err({ message: 'チャンネルを作成できませんでした' }),
      );
      const { user, dialog, button } = await openReady();
      await user.click(button);
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^チャンネルを作成できませんでした$/,
      );
      expect(await guildRadio(dialog, '夜霧卓')).toBeChecked();

      const { respond } = holdResponse(createSessionChannelsAction);
      await user.click(button);
      expect(createSessionChannelsAction).toHaveBeenCalledTimes(2);
      expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
      await respond(ok(undefined));
      await expectClosed();
    },
  );

  it('失敗のあとサーバーを選び直すと、前のサーバーの失敗は消える', async () => {
    vi.mocked(listChannelGuildsAction).mockResolvedValue(linked(OWN, WEEKEND));
    vi.mocked(createSessionChannelsAction).mockResolvedValue(
      err({ message: 'チャンネルを作成できませんでした' }),
    );
    const { user, dialog } = await openDialog();
    await user.click(await guildRadio(dialog, '夜霧卓'));
    const button = await createButton(dialog);
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    await user.click(button);
    await dialog.findByRole('alert');
    await user.click(await guildRadio(dialog, '週末の会'));
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('失敗を見て閉じ、開き直すと、前の失敗は出さない', async () => {
    vi.mocked(createSessionChannelsAction).mockResolvedValue(
      err({ message: 'チャンネルを作成できませんでした' }),
    );
    const { user, dialog, button } = await openReady();
    await user.click(button);
    await dialog.findByRole('alert');
    await user.click(dialog.getByRole('button', { name: 'キャンセル' }));
    await expectClosed();
    await user.click(
      section().getByRole('button', { name: 'チャンネルを作成' }),
    );
    await screen.findByRole('radio', { name: '夜霧卓' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it(
    'ログインが切れていたら案内を開き、未登録や確認の障害ではその理由を出す',
    { meta: { commonEvidence: ['session-channel-creation-login'] } },
    async () => {
      vi.mocked(createSessionChannelsAction).mockResolvedValueOnce(
        err({ reason: 'unregistered', message: '登録が必要です' }),
      );
      const { user, dialog, button } = await openReady();
      await user.click(button);
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        'チャンネルを作成できませんでした。登録が必要です',
      );
      vi.mocked(createSessionChannelsAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await user.click(button);
      expect(
        await screen.findByRole('dialog', { name: /ログイン/ }),
      ).toHaveTextContent('チャンネルを作成できませんでした');
    },
  );

  it(
    '返事が届かないと、作成中のまま裏で結果を読み、できていれば画面を変え、できていなければ失敗を知らせる',
    {
      meta: {
        criteria: ['sessions.channel-create.error.answer-lost'],
        commonEvidence: ['session-channel-creation-answer-lost'],
      },
    },
    async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.mocked(createSessionChannelsAction).mockRejectedValue(
        new Error('通信断'),
      );
      const { dialog, button, receive } = await openReady();
      vi.mocked(getChannelProgressAction).mockResolvedValue(ok('none'));
      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveAccessibleName(/作成中/));
      await act(() => vi.advanceTimersByTimeAsync(4_000));
      expect(button).toHaveAccessibleName(/作成中/);
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^チャンネルを作成できませんでした$/,
      );
      expect(button).toHaveAccessibleName('作成');
      expect(refresh).not.toHaveBeenCalled();

      // 1回読めなくても、次に読めた結果を使う
      vi.mocked(getChannelProgressAction)
        .mockRejectedValueOnce(new Error('通信断'))
        .mockResolvedValue(ok('creating'));
      fireEvent.click(button);
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(button).toHaveAccessibleName(/作成中/);
      expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(refresh).toHaveBeenCalledOnce();
      channels({ created: CREATED });
      await receive({});
      await expectClosed();
      expect(section().getByText('作成済み')).toBeVisible();
    },
  );

  it(
    '作成の結果も読めないと、作成できたか確認できなかったことを知らせ、もう一度「作成」を押せる',
    {
      meta: {
        criteria: ['sessions.channel-create.error.no-answer'],
        commonEvidence: ['session-channel-creation-no-answer'],
      },
    },
    async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.mocked(createSessionChannelsAction).mockRejectedValue(
        new Error('通信断'),
      );
      const { dialog, button } = await openReady();
      vi.mocked(getChannelProgressAction).mockResolvedValue(
        err(new Error('内部の事情')),
      );
      fireEvent.click(button);
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^サーバーに接続できず、チャンネルを作成できたか確認できませんでした$/,
      );
      expect(getChannelProgressAction).toHaveBeenCalledTimes(3);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(getChannelProgressAction).toHaveBeenCalledTimes(3);
      fireEvent.click(button);
      await waitFor(() =>
        expect(createSessionChannelsAction).toHaveBeenCalledTimes(2),
      );
    },
  );

  it('返事が届かないまま画面を離れると、結果を読むのをやめる', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(createSessionChannelsAction).mockRejectedValue(
      new Error('通信断'),
    );
    const { button } = await openReady();
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName(/作成中/));
    cleanup();
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(getChannelProgressAction).not.toHaveBeenCalled();
  });
});
