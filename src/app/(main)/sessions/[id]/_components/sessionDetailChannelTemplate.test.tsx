import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { updateSessionChannelTemplateAction } from '../actions';
import { getSessionChannelTemplate } from '../channelTemplateAdapter';
import {
  CHANNEL_TEMPLATE_FAILED_MESSAGE,
  CHANNELS_CREATED_MESSAGE,
} from '../messages';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import {
  CREATOR_ID,
  createDetail,
  createMember,
  holdResponse,
  MANAGERS,
  NON_MANAGERS,
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { getOwnChannelTemplates } from '@/app/(main)/settings/channel-templates/adapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { TEMPLATE_MISSING_MESSAGE } from '@/lib/channelTemplates/missingTemplate';
import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';
import { err, ok } from '@/types/result';

import type { PropsWithChildren } from 'react';
import type { SessionChannelTemplate, SessionDetail } from '../../interface';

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

// 1つの test の中で画面を何度も開くため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const SECTION = 'Discordのチャンネル';
const STANDARD: SessionChannelTemplate = {
  templateId: 'standard',
  name: '標準',
  ownerName: null,
  unlinkedUserIds: [],
  isCreating: false,
  created: null,
};
const CREATED = {
  templateName: '標準',
  channelCount: 7,
  isDeleting: false,
  isDeletionFailed: false,
  openChannel: {
    guildId: '900000000000000001',
    channelId: '900000000000000002',
  },
};
const OWN = {
  templateId: '01J00000000000000000000001',
  name: 'いつもの卓',
  channels: CHANNEL_TEMPLATE_PRESETS.simple.channels,
  updatedAt: '2026-03-01T00:00:00Z',
  shareId: null,
};
const FAILED = err(new Error('取得できませんでした'));

const selecting = (overrides: Partial<SessionChannelTemplate> = {}) =>
  vi
    .mocked(getSessionChannelTemplate)
    .mockResolvedValue(ok({ ...STANDARD, ...overrides }));

const QueryWrapper = createQueryTestWrapper({
  queryClient: createTestQueryClient(),
});
const Wrapper = ({ children }: PropsWithChildren) => (
  <QueryWrapper>
    <AuthPromptProvider>{children}</AuthPromptProvider>
  </QueryWrapper>
);

const open = (viewerId: string | null = CREATOR_ID) =>
  openSessionDetail({ viewerId, Wrapper });

const select = () =>
  region(SECTION).getByRole('combobox', { name: 'チャンネル構成' });
const choose = async (name: RegExp) => {
  await userEvent.click(select());
  await userEvent.click(await screen.findByRole('option', { name }));
};

/** 節と目次の項目が出ているか */
const shownPlaces = () => ({
  section: screen.queryByRole('region', { name: SECTION }) !== null,
  toc: screen.queryAllByRole('link', { name: SECTION }).length > 0,
});

beforeEach(() => {
  refresh.mockReset();
  selecting();
  vi.mocked(getOwnChannelTemplates).mockResolvedValue(ok([OWN]));
  vi.mocked(updateSessionChannelTemplateAction)
    .mockReset()
    .mockResolvedValue(ok(undefined));
});

describe('「Discordのチャンネル」の節を出す人と状態', () => {
  it(
    '主催者にだけ節と目次の項目を出し、ほかの人の分は構成を読みもしない',
    { meta: { criteria: ['sessions.channel-template.access.section-hidden'] } },
    async () => {
      for (const viewerId of MANAGERS) {
        await open(viewerId);
        expect(shownPlaces(), viewerId).toEqual({ section: true, toc: true });
      }
      vi.mocked(getSessionChannelTemplate).mockClear();
      for (const viewerId of NON_MANAGERS) {
        await open(viewerId);
        expect(shownPlaces(), `${viewerId}`).toEqual({
          section: false,
          toc: false,
        });
      }
      expect(getSessionChannelTemplate).not.toHaveBeenCalled();
    },
  );

  it(
    '終了・中止したセッションでは、作成済みのチャンネルがあるときだけ節を出す',
    { meta: { criteria: ['sessions.channel-template.access.closed-hidden'] } },
    async () => {
      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        const openEnded = () =>
          openSessionDetail({
            viewerId: CREATOR_ID,
            session: createDetail({ sessionPhase }),
            Wrapper,
          });
        selecting();
        await openEnded();
        expect(shownPlaces()).toEqual({ section: false, toc: false });

        selecting({ created: { ...CREATED, templateName: 'いつもの卓' } });
        await openEnded();
        expect(shownPlaces()).toEqual({ section: true, toc: true });
        expect(region(SECTION).getByText('作成済み')).toBeVisible();

        // 作成済みかどうかが分からないまま、節を消さない
        vi.mocked(getSessionChannelTemplate).mockResolvedValue(FAILED);
        await openEnded();
        expect(
          region(SECTION).getByText('チャンネル構成を取得できませんでした'),
        ).toBeVisible();
      }
    },
  );
});

describe('チャンネル構成の欄', () => {
  it(
    '選ばれている構成の名前と、中身の要約を出す',
    { meta: { criteria: ['sessions.channel-template.select.default#detail'] } },
    async () => {
      await open();
      expect(select()).toHaveTextContent('標準');
      expect(region(SECTION).getByText('7種類・PL別あり')).toBeVisible();

      selecting({ templateId: OWN.templateId, name: OWN.name });
      await open();
      expect(select()).toHaveTextContent('いつもの卓');
      expect(region(SECTION).getByText('3種類・PL別あり')).toBeVisible();
    },
  );

  it(
    '選ぶとすぐに表示が変わり、保存のボタンを押さなくても保存される',
    {
      meta: {
        criteria: ['sessions.channel-template.select.save#shown-at-once'],
      },
    },
    async () => {
      const { refresh: receive } = await open();
      const saving = holdResponse(updateSessionChannelTemplateAction);
      await choose(/いつもの卓/);
      expect(select()).toHaveTextContent('いつもの卓');
      expect(
        updateSessionChannelTemplateAction,
      ).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        OWN.templateId,
      );

      selecting({ templateId: OWN.templateId, name: OWN.name });
      await receive({});
      await saving.respond(ok(undefined));
      expect(select()).toHaveTextContent('いつもの卓');
    },
  );

  it(
    'ほかの主催者のテンプレートが選ばれていれば、その名前と作った人の名前を出す',
    { meta: { criteria: ['sessions.channel-template.select.other-owner'] } },
    async () => {
      selecting({
        templateId: '01J00000000000000000000009',
        name: '密談多めの卓',
        ownerName: 'ミナ',
      });
      await open();
      expect(select()).toHaveTextContent('密談多めの卓');
      expect(region(SECTION).getByText('ミナのテンプレート')).toBeVisible();
    },
  );

  it(
    '作成済みなら、選ぶ欄の代わりに、使ったテンプレートの名前と「作成済み」の札を出す',
    { meta: { criteria: ['sessions.channel-template.select.created'] } },
    async () => {
      // 選ばれている構成ではなく、作成に使ったものを出す
      selecting({ created: { ...CREATED, templateName: 'テキストのみ' } });
      vi.mocked(getOwnChannelTemplates).mockResolvedValue(FAILED);
      await open();
      const section = region(SECTION);
      expect(section.getByText('テキストのみ')).toBeVisible();
      expect(section.getByText('作成済み')).toBeVisible();
      expect(section.queryByRole('combobox')).not.toBeInTheDocument();
      expect(section.queryByText('標準')).not.toBeInTheDocument();

      // 使ったテンプレートの名前が記録に無ければ、札だけを出す
      selecting({ created: { ...CREATED, templateName: null } });
      await open();
      expect(region(SECTION).getByText('作成済み')).toBeVisible();
      expect(region(SECTION).queryByText('標準')).not.toBeInTheDocument();
    },
  );
});

describe('Discord未連携の参加者への注意', () => {
  const NOTICE = 'Discord未連携でチャンネルに入れない参加者';
  const spectator = createMember('観戦の人', { participantType: 'SPECTATOR' });
  const unnamed = createMember('', { participantType: 'SPECTATOR' });
  const unlinkedUserIds = [spectator.userId, player.userId];
  const openIn = (sessionPhase: SessionDetail['sessionPhase']) => {
    const detail = createDetail({ sessionPhase });
    return openSessionDetail({
      viewerId: CREATOR_ID,
      Wrapper,
      session: {
        ...detail,
        participants: [...detail.participants, spectator, unnamed],
      },
    });
  };
  const notice = () => region(SECTION).queryByRole('list', { name: NOTICE });

  it(
    '開催前と進行中のセッションでは、構成を選ぶときも、チャンネルを作ったあとも、未連携の参加者の名前を出す',
    { meta: { criteria: ['auth.providers.session-unlinked-notice'] } },
    async () => {
      for (const sessionPhase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const)
        for (const created of [null, CREATED]) {
          selecting({ unlinkedUserIds, created });
          await openIn(sessionPhase);
          expect(region(SECTION).getByText(NOTICE)).toBeVisible();
          const people = within(
            region(SECTION).getByRole('list', { name: NOTICE }),
          ).getAllByRole('listitem');
          expect(people).toHaveLength(2);
          for (const [index, name] of ['プレイヤーの人', '観戦の人'].entries())
            expect(people[index]).toHaveTextContent(name);
        }
    },
  );

  it('ニックネームが空の人は、参加者の一覧と同じく利用者名で出す', async () => {
    selecting({ unlinkedUserIds: [unnamed.userId] });
    await openIn('PREPARATION');
    expect(
      region(SECTION).getByRole('list', { name: NOTICE }),
    ).toHaveTextContent(unnamed.user.userName);
  });

  it(
    '全員が連携しているとき、チャンネルを削除している間、完了・中止のセッションでは出さない',
    { meta: { criteria: ['auth.providers.session-unlinked-none'] } },
    async () => {
      for (const created of [null, CREATED]) {
        selecting({ created });
        await openIn('PREPARATION');
        expect(notice()).not.toBeInTheDocument();
      }
      selecting({
        unlinkedUserIds,
        created: { ...CREATED, isDeleting: true },
      });
      await openIn('PREPARATION');
      expect(notice()).not.toBeInTheDocument();
      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        selecting({ unlinkedUserIds, created: CREATED });
        await openIn(sessionPhase);
        expect(notice()).not.toBeInTheDocument();
      }
    },
  );
});

describe('チャンネル構成の失敗', () => {
  it(
    '変更に失敗すると元の構成に戻して知らせ、選び直して保存できれば知らせを消す',
    {
      meta: {
        criteria: [
          'sessions.channel-template.error.save-failed',
          'sessions.channel-template.error.no-answer',
        ],
        commonEvidence: ['session-channel-template-save-failed'],
      },
    },
    async () => {
      await open();
      for (const { fail, message } of [
        {
          fail: () =>
            vi
              .mocked(updateSessionChannelTemplateAction)
              .mockResolvedValueOnce(
                err({ message: CHANNEL_TEMPLATE_FAILED_MESSAGE }),
              ),
          message: 'チャンネル構成を変更できませんでした',
        },
        {
          fail: () =>
            vi
              .mocked(updateSessionChannelTemplateAction)
              .mockResolvedValueOnce(
                err({ message: TEMPLATE_MISSING_MESSAGE }),
              ),
          message: TEMPLATE_MISSING_MESSAGE,
        },
        {
          fail: () =>
            vi
              .mocked(updateSessionChannelTemplateAction)
              .mockRejectedValue(new Error('通信が途切れた')),
          message:
            'サーバーに接続できず、チャンネル構成を変更できたか確認できませんでした',
        },
      ]) {
        fail();
        await choose(/いつもの卓/);
        expect(await screen.findByText(message)).toBeVisible();
        await waitFor(() => expect(select()).toHaveTextContent('標準'));
      }

      vi.mocked(updateSessionChannelTemplateAction).mockResolvedValue(
        ok(undefined),
      );
      await choose(/シンプル/);
      await waitFor(() =>
        expect(
          screen.queryByText(
            'サーバーに接続できず、チャンネル構成を変更できたか確認できませんでした',
          ),
        ).not.toBeInTheDocument(),
      );
    },
  );

  it(
    '応答が途切れても、送り直しで成功の応答が届けば、選んだ構成のまま失敗を知らせない',
    { meta: { criteria: ['sessions.channel-template.error.answer-lost'] } },
    async () => {
      await open();
      const save = vi.mocked(updateSessionChannelTemplateAction);
      save.mockRejectedValueOnce(new Error('通信が途切れた'));
      const resent = holdResponse(updateSessionChannelTemplateAction);
      await choose(/いつもの卓/);
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      expect(select()).toHaveTextContent('いつもの卓');
      expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
      await resent.respond(ok(undefined));
      expect(screen.queryByText(/ませんでした/)).toBeNull();
    },
  );

  it('裏で送り直している間に選び直すと、先の変更が終わってから、あとに選んだ構成を送る', async () => {
    await open();
    const save = vi.mocked(updateSessionChannelTemplateAction);
    save.mockRejectedValueOnce(new Error('通信が途切れた'));
    const resent = holdResponse(updateSessionChannelTemplateAction);
    await choose(/いつもの卓/);
    await choose(/シンプル/);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);

    save.mockResolvedValue(ok(undefined));
    await resent.respond(ok(undefined));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
    expect(save.mock.calls[2]).not.toEqual(save.mock.calls[0]);
  });

  it('開いている間にチャンネルが作られていたら、「作成済み」に変わっても、変更できなかった理由が残る', async () => {
    const { refresh: receive } = await open();
    const saving = holdResponse(updateSessionChannelTemplateAction);
    await choose(/いつもの卓/);
    selecting({ created: CREATED });
    await receive({});
    await saving.respond(err({ message: CHANNELS_CREATED_MESSAGE }));
    expect(region(SECTION).getByText('作成済み')).toBeVisible();
    expect(await screen.findByText(CHANNELS_CREATED_MESSAGE)).toBeVisible();
  });

  it('応答を待つ間に選び直して保存できれば、先の変更の失敗は残らない', async () => {
    await open();
    const first = holdResponse(updateSessionChannelTemplateAction);
    await choose(/いつもの卓/);
    const second = holdResponse(updateSessionChannelTemplateAction);
    await choose(/シンプル/);
    await first.respond(err({ message: CHANNEL_TEMPLATE_FAILED_MESSAGE }));
    expect(
      await screen.findByText(CHANNEL_TEMPLATE_FAILED_MESSAGE),
    ).toBeVisible();
    await second.respond(ok(undefined));
    await waitFor(() =>
      expect(
        screen.queryByText(CHANNEL_TEMPLATE_FAILED_MESSAGE),
      ).not.toBeInTheDocument(),
    );
  });

  it(
    'ログインが切れていたら案内を開き、未登録や確認の障害ではその理由を出す',
    { meta: { commonEvidence: ['session-channel-template-screen-viewer'] } },
    async () => {
      for (const reason of ['unregistered', 'unavailable'] as const) {
        await open();
        vi.mocked(updateSessionChannelTemplateAction).mockResolvedValueOnce(
          err({ reason, message: '確認の結果' }),
        );
        await choose(/いつもの卓/);
        expect(
          await screen.findByText(
            'チャンネル構成を変更できませんでした。確認の結果',
          ),
        ).toBeVisible();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      }

      await open();
      vi.mocked(updateSessionChannelTemplateAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await choose(/いつもの卓/);
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(/チャンネル構成を変更できませんでした/),
      ).toBeVisible();
    },
  );

  it(
    '取得できなければ、欄の代わりに失敗と再試行を出し、画面のほかの部分は使える',
    {
      meta: {
        criteria: ['sessions.channel-template.error.load-failed'],
        commonEvidence: ['session-channel-template-load-failed'],
      },
    },
    async () => {
      for (const fail of [
        () => vi.mocked(getOwnChannelTemplates).mockResolvedValueOnce(FAILED),
        () =>
          vi.mocked(getSessionChannelTemplate).mockResolvedValueOnce(FAILED),
      ]) {
        fail();
        await open();
        const section = region(SECTION);
        expect(section.getByRole('status')).toHaveTextContent(
          'チャンネル構成を取得できませんでした',
        );
        expect(section.queryByRole('combobox')).not.toBeInTheDocument();
        refresh.mockClear();
        await userEvent.click(section.getByRole('button', { name: '再試行' }));
        expect(refresh).toHaveBeenCalledOnce();

        await userEvent.click(
          region('GMメモ').getByRole('button', { name: 'GMメモを編集' }),
        );
        expect(
          region('GMメモ').getByRole('textbox', { name: 'GMメモ' }),
        ).toBeEnabled();
      }
    },
  );
});
