import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  getChannelProgressAction,
  requestChannelDeletionAction,
} from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';
import { CHANNELS_NOT_DELETED_MESSAGE } from '../messages';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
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
import type { CreatedSessionChannels } from '../../interface';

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
const DELETED = 'チャンネルを削除しました。';
const DELETED_AND_RECREATABLE =
  'チャンネルを削除しました。Discord で /channels を実行すると作り直せます。';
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
const DELETING = { ...CREATED, isDeleting: true };

/** サーバーから届くチャンネルの状態。選んでいる構成は「シンプル」のまま変わらない */
const channels = (created: CreatedSessionChannels | null) =>
  vi.mocked(getSessionChannelTemplate).mockResolvedValue(
    ok({
      templateId: 'simple',
      name: 'シンプル',
      ownerName: null,
      unlinkedUserIds: [],
      isCreating: false,
      created,
    }),
  );

const open = (sessionPhase: 'RECRUITING' | 'COMPLETED' = 'RECRUITING') => {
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
const deleteButton = () =>
  section().queryByRole('button', { name: 'チャンネルを削除' });
const openDialog = async (
  button = 'チャンネルを削除',
  target = '9個のチャンネル',
) => {
  await userEvent.click(section().getByRole('button', { name: button }));
  return screen.findByRole('alertdialog', {
    name: `${target}を削除しますか？`,
  });
};
const confirmButton = (dialog: HTMLElement) =>
  within(dialog).getByRole('button', { name: '削除する' });
/** 確認に入力して実行する */
const submit = async (button?: string) => {
  const dialog = await openDialog(button);
  await userEvent.type(within(dialog).getByRole('textbox'), '削除する');
  await userEvent.click(confirmButton(dialog));
  return dialog;
};
const closed = () =>
  waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
  );

beforeEach(() => {
  mockVisibleClientRects();
  refresh.mockReset();
  channels(CREATED);
  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok([]));
  vi.mocked(requestChannelDeletionAction)
    .mockReset()
    .mockResolvedValue(ok(undefined));
  vi.mocked(getChannelProgressAction)
    .mockReset()
    .mockResolvedValue(ok('deleting'));
});

describe('チャンネルの削除を頼む', () => {
  it(
    'セッションの名前と消える数を示す確認が開き、「削除する」と入力するまで実行できない',
    { meta: { criteria: ['sessions.channel-delete.request.confirm'] } },
    async () => {
      await open();
      const dialog = await openDialog();
      expect(dialog).toHaveAccessibleDescription(mockSession.sessionName);
      const input = within(dialog).getByRole('textbox');
      expect(input).toHaveAccessibleDescription(
        'この操作は取り消せません。 参加者の書き込みや画像もすべて消えます。',
      );
      await waitFor(() => expect(input).toHaveFocus());
      for (const text of ['', '削除']) {
        if (text !== '') await userEvent.type(input, text);
        expect(confirmButton(dialog)).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(confirmButton(dialog));
      }
      expect(requestChannelDeletionAction).not.toHaveBeenCalled();

      await userEvent.type(input, 'する');
      await userEvent.click(confirmButton(dialog));
      expect(requestChannelDeletionAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
      );
    },
  );

  it(
    '実行すると、確認が閉じて「削除中」に変わり、「チャンネルを削除」のボタンが消える',
    {
      meta: {
        criteria: ['sessions.channel-delete.request.shown-at-once'],
        commonEvidence: ['session-channel-deletion-request-pending'],
      },
    },
    async () => {
      const { refresh: receive } = await open();
      const requesting = holdResponse(requestChannelDeletionAction);
      const dialog = await submit();
      // 返事を待つ間は、もう一度押しても送らず、閉じられない
      await userEvent.type(within(dialog).getByRole('textbox'), '{Enter}');
      expect(
        within(dialog).getByRole('button', { name: 'キャンセル' }),
      ).toBeDisabled();
      expect(requestChannelDeletionAction).toHaveBeenCalledOnce();
      channels(DELETING);
      await receive({});
      await requesting.respond(ok(undefined));
      await closed();
      expect(section().getByText('削除中')).toBeVisible();
      expect(section().queryByText('作成済み')).not.toBeInTheDocument();
      expect(deleteButton()).not.toBeInTheDocument();
      // 開いたボタンは無くなったので、見出しに移る
      await waitFor(() =>
        expect(section().getByRole('heading', { name: SECTION })).toHaveFocus(),
      );
    },
  );

  it(
    '失敗すると、確認を開いたまま理由を示し、作成済みの表示に戻って、もう一度実行できる',
    {
      meta: {
        criteria: ['sessions.channel-delete.error.request-failed'],
        commonEvidence: ['session-channel-deletion-request-failed'],
      },
    },
    async () => {
      await open();
      vi.mocked(requestChannelDeletionAction).mockResolvedValueOnce(
        err({ message: CHANNELS_NOT_DELETED_MESSAGE }),
      );
      const dialog = await submit();
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /^チャンネルを削除できませんでした$/,
      );
      expect(await screen.findByText('作成済み')).toBeInTheDocument();
      expect(within(dialog).getByRole('textbox')).toHaveValue('削除する');

      await userEvent.click(confirmButton(dialog));
      await closed();
      expect(requestChannelDeletionAction).toHaveBeenCalledTimes(2);
    },
  );

  it(
    '返事が途切れると裏で1回だけ頼み直して進み、それでも届かなければ、確認できなかったことを示してもう一度実行できる',
    {
      meta: {
        criteria: ['sessions.channel-delete.error.unconfirmed'],
        commonEvidence: ['session-channel-deletion-unconfirmed'],
      },
    },
    async () => {
      const lost = new Error('通信が途切れた');
      await open();
      vi.mocked(requestChannelDeletionAction)
        .mockRejectedValueOnce(lost)
        .mockRejectedValueOnce(lost)
        .mockRejectedValueOnce(lost);
      const dialog = await submit();
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        /^サーバーに接続できず、チャンネルを削除できたか確認できませんでした$/,
      );
      expect(requestChannelDeletionAction).toHaveBeenCalledTimes(2);

      await waitFor(() =>
        expect(confirmButton(dialog)).not.toHaveAttribute(
          'aria-disabled',
          'true',
        ),
      );
      await userEvent.click(confirmButton(dialog));
      await closed();
      expect(requestChannelDeletionAction).toHaveBeenCalledTimes(4);
    },
  );

  it(
    'ログインが切れていたら案内を開き、未登録や確認の障害ではその理由を出す',
    { meta: { commonEvidence: ['session-channel-deletion-screen-viewer'] } },
    async () => {
      for (const reason of ['unregistered', 'unavailable'] as const) {
        await open();
        vi.mocked(requestChannelDeletionAction).mockResolvedValueOnce(
          err({ reason, message: '確認の結果' }),
        );
        const dialog = await submit();
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          'チャンネルを削除できませんでした。確認の結果',
        );
      }

      await open();
      vi.mocked(requestChannelDeletionAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await submit();
      expect(
        within(await screen.findByRole('dialog')).getByText(
          /チャンネルを削除できませんでした/,
        ),
      ).toBeVisible();
      await closed();
    },
  );

  it(
    'ほかの主催者が先に消し終えていたら、確認が閉じて、構成を選ぶ欄に変わる',
    { meta: { criteria: ['sessions.channel-delete.error.already-gone'] } },
    async () => {
      const { refresh: receive } = await open();
      const status = section().getByRole('status');
      expect(status).toBeEmptyDOMElement();
      const requesting = holdResponse(requestChannelDeletionAction);
      await submit();
      channels(null);
      await receive({});
      await requesting.respond(ok(undefined));
      await closed();
      // 先に置いてあった領域に文が入るので、読み上げられる
      expect(section().getByRole('status')).toBe(status);
      expect(status).toHaveTextContent(DELETED_AND_RECREATABLE);
      expect(
        section().getByRole('combobox', { name: 'チャンネル構成' }),
      ).toHaveTextContent('シンプル');
      expect(section().queryByText('作成済み')).not.toBeInTheDocument();
    },
  );
});

describe('削除の終わり', () => {
  /** 削除中の画面を開き、終わったと分かって取り直すところまで進める */
  const finish = async (
    phase: 'RECRUITING' | 'COMPLETED',
    result: CreatedSessionChannels | null,
  ) => {
    channels(DELETING);
    refresh.mockReset();
    const { refresh: receive } = await open(phase);
    await waitFor(() =>
      expect(getChannelProgressAction).toHaveBeenCalledWith(
        mockSession.gameSessionId,
      ),
    );
    expect(section().getByRole('status')).toHaveTextContent(
      'チャンネルを削除しています',
    );
    expect(refresh).not.toHaveBeenCalled();

    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('none'));
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    channels(result);
    await receive({});
  };

  it(
    '開いたまま消し終わると、消したことと作り直し方を示し、選んでいた構成のまま選ぶ欄に戻る',
    { meta: { criteria: ['sessions.channel-delete.done.reselect'] } },
    async () => {
      await finish('RECRUITING', null);
      expect(section().getByRole('status')).toHaveTextContent(
        DELETED_AND_RECREATABLE,
      );
      expect(
        section().getByRole('combobox', { name: 'チャンネル構成' }),
      ).toHaveTextContent('シンプル');
    },
  );

  it(
    '終わったセッションでは、消したことだけを示し、構成を選ぶ欄は出さない',
    { meta: { criteria: ['sessions.channel-delete.done.closed'] } },
    async () => {
      await finish('COMPLETED', null);
      expect(section().getByRole('status').textContent).toBe(DELETED);
      expect(section().queryByRole('combobox')).not.toBeInTheDocument();
    },
  );

  it('消し終わる前に主催者でなくなったら、消したことにせず、節を出さない', async () => {
    channels(DELETING);
    const { refresh: receive } = await open();
    channels(null);
    await receive({ managerIds: [] });
    expect(
      screen.queryByRole('region', { name: SECTION }),
    ).not.toBeInTheDocument();
  });

  it('止まったあとにもう一度頼むと、返事を待つ間は前の失敗を出さない', async () => {
    channels({ ...CREATED, isDeletionFailed: true });
    await open();
    const status = section().getByRole('status');
    expect(status).toHaveTextContent('削除できませんでした');
    const requesting = holdResponse(requestChannelDeletionAction);
    await submit('残りを削除');
    expect(status).toHaveTextContent(/^チャンネルを削除しています$/);
    await requesting.respond(err({ message: CHANNELS_NOT_DELETED_MESSAGE }));
    await waitFor(() =>
      expect(status).toHaveTextContent('削除できませんでした'),
    );
  });

  it(
    '途中で止まると、残ったものと権限を確かめることを示し、残りの削除をもう一度頼める',
    { meta: { criteria: ['sessions.channel-delete.error.remaining'] } },
    async () => {
      for (const { channelCount, label, target, warning } of [
        {
          channelCount: 3,
          label: '残り 3個',
          target: '3個のチャンネル',
          warning:
            'この操作は取り消せません。 参加者の書き込みや画像もすべて消えます。',
        },
        {
          channelCount: 0,
          label: 'カテゴリだけ残り',
          target: 'カテゴリ',
          warning: 'この操作は取り消せません。',
        },
      ]) {
        vi.mocked(getChannelProgressAction).mockResolvedValue(ok('deleting'));
        await finish('RECRUITING', {
          ...CREATED,
          channelCount,
          isDeletionFailed: true,
        });
        expect(section().getByRole('status')).toHaveTextContent(
          `${target}を削除できませんでした。Bot の「チャンネルの管理」の権限を確かめてください。`,
        );
        expect(section().getByText(label)).toBeVisible();
        expect(section().queryByText('作成済み')).not.toBeInTheDocument();
        const dialog = await openDialog('残りを削除', target);
        expect(within(dialog).getByRole('textbox')).toHaveAccessibleDescription(
          warning,
        );
      }
    },
  );
});
