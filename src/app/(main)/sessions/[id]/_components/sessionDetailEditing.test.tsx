import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  deleteLinkAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  upsertLinkAction,
} from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createDetail,
  createMember,
  definitionList,
  gm,
  holdResponse,
  intro,
  openAsManager,
  openSessionDetail,
  player,
  region,
  statValue,
} from '@/__tests__/helpers/sessionDetail';
import { searchScenariosForSessionAction } from '@/app/(main)/sessions/new/actions';
import { err, ok } from '@/types/result';

import type { SessionLink } from '../../interface';
import type { ScenarioSummary } from '../../new/interface';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../scenarios/adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../channelTemplateViewModel', () => ({
  loadChannelTemplateView: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

vi.mock('@/app/(main)/sessions/new/actions', () => ({
  searchScenariosForSessionAction: vi.fn(),
}));

// ダイアログを何度も開いて入力するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const FAILED = '保存できませんでした';
const failed = () => err({ message: FAILED });
const id = mockSession.gameSessionId;

beforeEach(() => {
  mockVisibleClientRects();
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

/** 検索で見つかるシナリオ */
const scenario = {
  scenarioId: '01HTESTSCENARIO002BBBB',
  name: '剣と灯火の街道',
  author: null,
  systemName: 'ソード・ワールド2.5',
  systemColor: 'oklch(0.674 0.103 153)',
  minPlayer: 2,
  maxPlayer: 4,
  minPlaytime: 60,
  maxPlaytime: 90,
  handoutType: 'PUBLIC',
  scenarioImageUrl: null,
} satisfies ScenarioSummary;

describe('基本情報の編集', () => {
  const openForm = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: '基本情報を編集' }));
    return region('基本情報');
  };

  it(
    'セッション名・募集文・参加上限数・初心者歓迎・公開範囲を変えて保存すると、応答を待たずに表示が変わる',
    { meta: { criteria: ['sessions.detail.info.edit'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(updateBasicInfoAction);
      const changed = {
        sessionName: '雪の館',
        sessionDescription: '新しい募集文',
        maxParticipantCount: 6,
        isBeginnerFriendly: true,
        visibility: 'FOLLOWERS_ONLY',
      } as const;
      const detail = await openAsManager({
        sessionName: '雨の館',
        sessionDescription: '元の募集文',
        maxParticipantCount: 5,
        isBeginnerFriendly: false,
        visibility: 'PUBLIC',
      });
      const form = await openForm(user);
      const rewrite = async (input: HTMLElement, text: string) => {
        await user.clear(input);
        await user.type(input, text);
      };
      await rewrite(
        form.getByRole('textbox', { name: /セッション名/ }),
        changed.sessionName,
      );
      await rewrite(
        form.getByRole('textbox', { name: /募集文/ }),
        changed.sessionDescription,
      );
      await rewrite(
        form.getByRole('spinbutton', { name: '参加上限の人数' }),
        String(changed.maxParticipantCount),
      );
      await user.click(form.getByRole('checkbox', { name: '初心者歓迎' }));
      await user.click(form.getByRole('radio', { name: 'フォロワーのみ' }));
      await user.click(form.getByRole('button', { name: '保存' }));

      const expectChanged = () => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
          '雪の館',
        );
        expect(intro().getByText('初心者歓迎')).toBeVisible();
        expect(statValue('参加者')).toBe('2 / 6人');
        expect(region('参加者').getByText('2 / 6人')).toBeVisible();
        expect(definitionList(region('基本情報'))).toEqual(
          expect.arrayContaining([
            ['最大人数', '6人（PL）'],
            ['公開範囲', 'フォロワーのみ'],
          ]),
        );
        expect(region('募集内容').getByText('新しい募集文')).toBeVisible();
      };
      await waitFor(expectChanged);
      expect(updateBasicInfoAction).toHaveBeenCalledExactlyOnceWith(
        id,
        mockSession.updatedAt,
        expect.objectContaining(changed),
        false,
      );

      await detail.refresh(changed);
      await save.respond(ok(undefined));
      expectChanged();
      expect(region('基本情報').queryByRole('textbox')).toBeNull();
    },
  );

  it('シナリオを解除して保存すると、応答を待つ間は前のシナリオとシステムを出さない', async () => {
    const user = userEvent.setup();
    const save = holdResponse(updateBasicInfoAction);
    await openAsManager({ sessionPhase: 'RECRUITING' });
    expect(region('基本情報').getByText('システム')).toBeVisible();
    const form = await openForm(user);
    await user.click(form.getByRole('button', { name: 'シナリオを解除' }));
    await user.click(form.getByRole('button', { name: '保存' }));

    await waitFor(() =>
      expect(definitionList(region('基本情報'))).toContainEqual([
        'シナリオ',
        '未設定',
      ]),
    );
    expect(region('基本情報').queryByText('システム')).toBeNull();
    await save.respond(failed());
  });

  it('保存に失敗すると、入力した値を残したまま編集に戻り、保存のボタンにフォーカスする', async () => {
    const user = userEvent.setup();
    const save = holdResponse(updateBasicInfoAction);
    await openAsManager({ sessionName: '雨の館' });
    const form = await openForm(user);
    const name = form.getByRole('textbox', { name: /セッション名/ });
    await user.clear(name);
    await user.type(name, '雪の館');
    await user.click(form.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(name).not.toBeVisible());
    // ブラウザは隠れた要素のフォーカスを外すが、jsdom は外さない
    form.getByRole('button', { name: '保存', hidden: true }).blur();

    await save.respond(failed());
    await waitFor(() => expect(name).toBeVisible());
    expect(name).toHaveValue('雪の館');
    expect(form.getByRole('button', { name: '保存' })).toHaveFocus();
  });

  it(
    '保存に失敗すると、変えて見せていたセッション名と募集文が保存前に戻り、エラーを表示する',
    { meta: { criteria: ['sessions.detail.error.info-reverts'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(updateBasicInfoAction);
      await openAsManager({
        sessionName: '雨の館',
        sessionDescription: '元の募集文',
      });
      const form = await openForm(user);
      const name = form.getByRole('textbox', { name: /セッション名/ });
      await user.clear(name);
      await user.type(name, '雪の館');
      const description = form.getByRole('textbox', { name: /募集文/ });
      await user.clear(description);
      await user.type(description, '新しい募集文');
      await user.click(form.getByRole('button', { name: '保存' }));

      const title = screen.getByRole('heading', { level: 1 });
      await waitFor(() => expect(title).toHaveTextContent('雪の館'));
      expect(region('募集内容').getByText('新しい募集文')).toBeVisible();

      await save.respond(failed());
      expect(await form.findByRole('alert')).toHaveTextContent(FAILED);
      await waitFor(() => expect(title).toHaveTextContent('雨の館'));
      expect(region('募集内容').getByText('元の募集文')).toBeVisible();
    },
  );

  it(
    '募集中と準備中の主催者は、シナリオを検索して選び直すか、解除して保存できる',
    { meta: { criteria: ['sessions.detail.info.scenario-change'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateBasicInfoAction).mockResolvedValue(ok(undefined));
      vi.mocked(searchScenariosForSessionAction).mockResolvedValue(
        ok([scenario]),
      );
      const savedScenario = () =>
        vi.mocked(updateBasicInfoAction).mock.lastCall?.[2].scenarioId;

      for (const sessionPhase of ['RECRUITING', 'PREPARATION'] as const) {
        const open = () => openAsManager({ sessionPhase });
        await open();
        const form = await openForm(user);
        await user.click(form.getByRole('button', { name: 'シナリオを変更' }));
        const search = within(
          await screen.findByRole('dialog', { name: 'シナリオを選ぶ' }),
        );
        await user.type(
          search.getByRole('searchbox', { name: 'シナリオ名で検索' }),
          '灯火',
        );
        await waitFor(
          () =>
            expect(searchScenariosForSessionAction).toHaveBeenLastCalledWith(
              expect.objectContaining({ scenarioName: '灯火' }),
            ),
          // 検索は入力が止まってから始まる
          { timeout: 5_000 },
        );
        await user.click(
          await search.findByRole(
            'radio',
            { name: /剣と灯火の街道/ },
            { timeout: 5_000 },
          ),
        );
        await user.click(search.getByRole('button', { name: '選択' }));
        expect(await form.findByText('剣と灯火の街道')).toBeVisible();
        await user.click(form.getByRole('button', { name: '保存' }));
        await waitFor(() =>
          expect(savedScenario()).toBe('01HTESTSCENARIO002BBBB'),
        );

        await open();
        const reopened = await openForm(user);
        await user.click(
          reopened.getByRole('button', { name: 'シナリオを解除' }),
        );
        expect(reopened.getByText('シナリオ未設定')).toBeVisible();
        await user.click(reopened.getByRole('button', { name: '保存' }));
        await waitFor(() => expect(savedScenario()).toBeNull());
      }
    },
  );

  it(
    'シナリオの検索に失敗すると、入力を残したままダイアログに理由を出し、再試行で候補を出す',
    { meta: { commonEvidence: ['session-detail-scenario-search-retry'] } },
    async () => {
      const user = userEvent.setup();
      for (const reason of [
        '',
        '。利用者を確認できませんでした',
        '。はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
      ]) {
        vi.mocked(searchScenariosForSessionAction)
          .mockReset()
          .mockResolvedValue(ok([scenario]));
        await openAsManager({ sessionPhase: 'RECRUITING' });
        const form = await openForm(user);
        await user.click(form.getByRole('button', { name: 'シナリオを変更' }));
        const search = within(
          await screen.findByRole('dialog', { name: 'シナリオを選ぶ' }),
        );
        const candidate = { name: new RegExp(scenario.name) };
        expect(await search.findByRole('radio', candidate)).toBeVisible();

        vi.mocked(searchScenariosForSessionAction).mockResolvedValueOnce(
          err({ message: `シナリオを検索できませんでした${reason}` }),
        );
        const nameInput = search.getByRole('searchbox', {
          name: 'シナリオ名で検索',
        });
        await user.type(nameInput, '灯火');
        const alert = await search.findByRole(
          'alert',
          {},
          // 検索は入力が止まってから始まる
          { timeout: 5_000 },
        );
        expect(alert).toHaveTextContent(
          `シナリオを検索できませんでした${reason}再試行`,
        );
        expect(search.queryByRole('radio')).toBeNull();
        expect(search.queryByText(/見つかりません/)).toBeNull();
        expect(nameInput).toHaveValue('灯火');

        await user.click(within(alert).getByRole('button', { name: '再試行' }));
        expect(await search.findByRole('radio', candidate)).toBeVisible();
        expect(search.queryByRole('alert')).toBeNull();
        expect(searchScenariosForSessionAction).toHaveBeenLastCalledWith(
          expect.objectContaining({ scenarioName: '灯火' }),
        );
      }
    },
  );

  it(
    '進行中・完了・中止の編集には、シナリオを変える入口を出さない',
    { meta: { criteria: ['sessions.detail.info.scenario-change-hidden'] } },
    async () => {
      const user = userEvent.setup();
      for (const sessionPhase of [
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const) {
        await openAsManager({ sessionPhase });
        const form = await openForm(user);
        expect(form.getByRole('button', { name: '保存' })).toBeEnabled();
        expect(
          form.queryByRole('button', { name: /シナリオ/ }),
        ).not.toBeInTheDocument();
      }
    },
  );
});

describe('自分のキャラシの URL の編集', () => {
  const URL_LABEL = 'キャラクターシートURL';
  const card = () => region('参加者');
  const sheet = () => card().queryByRole('link', { name: 'キャラシあり' });

  it(
    '「登録」か編集のボタンから URL を入れて保存すると、応答を待たずにキャラシの表示が変わる',
    { meta: { criteria: ['sessions.detail.sheet.edit'] } },
    async () => {
      const user = userEvent.setup();
      const url = 'https://example.com/sheet/new';
      const unregistered = createMember('未登録の人');
      const cases = [
        { member: unregistered, open: '登録' },
        { member: player, open: `${URL_LABEL}を編集` },
      ];
      for (const { member, open } of cases) {
        const save = holdResponse(updateCharacterSheetAction);
        const detail = await openSessionDetail({
          viewerId: member.userId,
          session: createDetail({ participants: [gm, member] }),
        });
        await user.click(card().getByRole('button', { name: open }));
        const input = card().getByRole('textbox', { name: URL_LABEL });
        expect(input).toHaveValue(member.characterSheetUrl ?? '');
        await user.clear(input);
        await user.type(input, url);
        await user.click(card().getByRole('button', { name: '保存' }));
        await waitFor(() => expect(sheet()).toHaveAttribute('href', url));
        expect(updateCharacterSheetAction).toHaveBeenLastCalledWith(id, url);

        await detail.refresh({
          participants: [gm, { ...member, characterSheetUrl: url }],
        });
        await save.respond(ok(undefined));
        expect(sheet()).toHaveAttribute('href', url);
        expect(card().queryByRole('textbox')).toBeNull();
      }

      // 観戦者も登録でき、応答を待たずに「登録」が編集のボタンに変わる
      const spectator = createMember('観戦の人', {
        participantType: 'SPECTATOR',
      });
      const save = holdResponse(updateCharacterSheetAction);
      await openSessionDetail({
        viewerId: spectator.userId,
        session: createDetail({ participants: [gm, spectator] }),
      });
      await user.click(card().getByRole('button', { name: '登録' }));
      await user.type(card().getByRole('textbox', { name: URL_LABEL }), url);
      await user.click(card().getByRole('button', { name: '保存' }));
      expect(
        await card().findByRole('button', { name: `${URL_LABEL}を編集` }),
      ).toBeVisible();
      expect(updateCharacterSheetAction).toHaveBeenLastCalledWith(id, url);
      await save.respond(ok(undefined));

      // GM には、自分のカードに登録の入口が出ない
      await openSessionDetail({ viewerId: gm.userId });
      expect(
        card().queryByRole('button', { name: /^登録$|URLを編集/ }),
      ).toBeNull();
    },
  );

  it(
    '入力欄を空にして保存すると、未登録に戻る',
    { meta: { criteria: ['sessions.detail.sheet.clear'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateCharacterSheetAction).mockResolvedValue(ok(undefined));
      const detail = await openSessionDetail({ viewerId: player.userId });
      expect(sheet()).toBeVisible();
      await user.click(
        card().getByRole('button', { name: `${URL_LABEL}を編集` }),
      );
      await user.clear(card().getByRole('textbox', { name: URL_LABEL }));
      await user.click(card().getByRole('button', { name: '保存' }));
      await waitFor(() =>
        expect(updateCharacterSheetAction).toHaveBeenCalledExactlyOnceWith(
          id,
          '',
        ),
      );
      await detail.refresh({
        participants: [gm, { ...player, characterSheetUrl: null }],
      });

      expect(await card().findByText('キャラシ未提出')).toBeVisible();
      expect(card().getByRole('button', { name: '登録' })).toBeEnabled();
      expect(sheet()).toBeNull();
    },
  );

  it(
    '入力中に「キャンセル」を押すと、入力欄が閉じて URL は変わらない',
    { meta: { criteria: ['sessions.detail.sheet.cancel'] } },
    async () => {
      const user = userEvent.setup();
      await openSessionDetail({ viewerId: player.userId });
      const edit = () =>
        user.click(card().getByRole('button', { name: `${URL_LABEL}を編集` }));
      await edit();
      await user.type(card().getByRole('textbox', { name: URL_LABEL }), '/x');
      await user.click(card().getByRole('button', { name: 'キャンセル' }));

      expect(card().queryByRole('textbox')).toBeNull();
      expect(sheet()).toHaveAttribute('href', player.characterSheetUrl);
      expect(updateCharacterSheetAction).not.toHaveBeenCalled();
      await edit();
      expect(card().getByRole('textbox', { name: URL_LABEL })).toHaveValue(
        player.characterSheetUrl,
      );
    },
  );

  it(
    '保存に失敗すると、入力欄は入れた URL を保ったまま開いていて、エラーを表示する',
    { meta: { criteria: ['sessions.detail.error.sheet-keeps-input'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateCharacterSheetAction).mockResolvedValue(failed());
      await openSessionDetail({ viewerId: player.userId });
      await user.click(
        card().getByRole('button', { name: `${URL_LABEL}を編集` }),
      );
      const input = card().getByRole('textbox', { name: URL_LABEL });
      await user.type(input, '/x');
      await user.click(card().getByRole('button', { name: '保存' }));

      expect(await card().findByRole('alert')).toHaveTextContent(FAILED);
      await waitFor(() =>
        expect(card().getByRole('button', { name: '保存' })).toHaveFocus(),
      );
      expect(card().getByRole('textbox', { name: URL_LABEL })).toHaveValue(
        `${player.characterSheetUrl}/x`,
      );
    },
  );
});

describe('会場・ツールのリンクの編集', () => {
  // ダイアログを開いている間は背景が読み上げから外れるので、隠れたものも探す
  const tools = () =>
    within(screen.getByRole('region', { name: '会場・ツール', hidden: true }));
  const link = {
    linkId: 'link-a',
    sessionId: id,
    linkType: 'CCFOLIA',
    url: 'https://ccfolia.com/rooms/a',
    label: '本番の部屋',
    createdAt: '2026-02-01T10:00:00Z',
    updatedAt: '2026-02-01T10:00:00Z',
  } satisfies SessionLink;
  const linkNames = () =>
    tools()
      .queryAllByRole('link', { hidden: true })
      .map(({ textContent }) => textContent);
  const openDialog = async (
    user: ReturnType<typeof userEvent.setup>,
    button: string,
    dialogName: string,
  ) => {
    await user.click(tools().getByRole('button', { name: button }));
    return screen.findByRole('dialog', { name: dialogName });
  };
  const chooseType = async (
    user: ReturnType<typeof userEvent.setup>,
    dialog: HTMLElement,
    type: string,
  ) => {
    await user.click(
      within(dialog).getByRole('combobox', { name: 'リンクタイプ' }),
    );
    await user.click(await screen.findByRole('option', { name: type }));
  };
  const fill = async (
    user: ReturnType<typeof userEvent.setup>,
    dialog: HTMLElement,
    { url, label }: { url: string; label: string },
  ) => {
    const urlInput = within(dialog).getByRole('textbox', { name: /URL/ });
    const labelInput = within(dialog).getByRole('textbox', { name: /ラベル/ });
    await user.clear(urlInput);
    await user.type(urlInput, url);
    await user.clear(labelInput);
    if (label !== '') await user.type(labelInput, label);
    return { urlInput, labelInput };
  };

  it(
    '種類・URL・ラベルを入れて追加すると、応答を待たずにリンクが加わり、ダイアログが閉じる',
    { meta: { criteria: ['sessions.detail.links.add'] } },
    async () => {
      const user = userEvent.setup();
      for (const { type, value, url, label } of [
        {
          type: 'Discord',
          value: 'DISCORD',
          url: 'https://discord.gg/new',
          label: '連絡用',
        },
        // ラベルを省くと、種類の名前で並ぶ
        {
          type: 'Discord',
          value: 'DISCORD',
          url: 'https://discord.gg/new',
          label: '',
        },
        {
          type: 'ココフォリア',
          value: 'CCFOLIA',
          url: 'https://ccfolia.com/rooms/new',
          label: '部屋',
        },
        {
          type: 'その他',
          value: 'OTHER',
          url: 'https://example.com/new',
          label: '資料',
        },
      ] as const) {
        const save = holdResponse(upsertLinkAction);
        const detail = await openAsManager({ links: [link] });
        const dialog = await openDialog(user, 'リンクを追加', 'リンクを追加');
        await chooseType(user, dialog, type);
        await fill(user, dialog, { url, label });
        await user.click(within(dialog).getByRole('button', { name: '追加' }));
        await waitFor(() =>
          expect(upsertLinkAction).toHaveBeenLastCalledWith(
            id,
            expect.objectContaining({ linkType: value, url, label }),
            expect.any(String),
          ),
        );
        expect(linkNames()).toEqual(['本番の部屋', label || type]);

        const added = { ...link, linkId: 'new', linkType: value, url, label };
        await detail.refresh({ links: [link, added] });
        await save.respond(ok(undefined));
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        expect(linkNames()).toEqual(['本番の部屋', label || type]);
      }
    },
  );

  it(
    '値を変えて「更新」を押すと、応答を待たずに欄のリンクが変わる',
    { meta: { criteria: ['sessions.detail.links.edit'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(upsertLinkAction);
      const detail = await openAsManager({ links: [link] });
      const dialog = await openDialog(user, '本番の部屋を編集', 'リンクを編集');
      await chooseType(user, dialog, 'その他');
      const saved = {
        linkType: 'OTHER',
        url: 'https://example.com/b',
        label: '予備の部屋',
      } as const;
      await fill(user, dialog, saved);
      await user.click(within(dialog).getByRole('button', { name: '更新' }));
      await waitFor(() =>
        expect(upsertLinkAction).toHaveBeenCalledExactlyOnceWith(
          id,
          {
            linkId: link.linkId,
            ...saved,
          },
          null,
        ),
      );
      expect(linkNames()).toEqual(['予備の部屋']);
      expect(
        tools().getByRole('link', { name: '予備の部屋', hidden: true }),
      ).toHaveAttribute('href', saved.url);
      expect(tools().getByText('その他 ・ example.com')).toBeInTheDocument();

      await detail.refresh({ links: [{ ...link, ...saved }] });
      await save.respond(ok(undefined));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(linkNames()).toEqual(['予備の部屋']);
    },
  );

  const openDelete = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(tools().getByRole('button', { name: '本番の部屋を削除' }));
    return screen.findByRole('alertdialog', {
      name: '「本番の部屋」を削除しますか？',
    });
  };

  it(
    '削除の確認は「キャンセル」にフォーカスして開き、キャンセルなら残り、「削除する」なら消える',
    {
      meta: {
        criteria: [
          'sessions.detail.links.delete-confirm',
          'sessions.detail.a11y.link-delete-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(deleteLinkAction).mockResolvedValue(ok(undefined));
      const detail = await openAsManager({ links: [link] });
      const dialog = await openDelete(user);
      const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
      await waitFor(() => expect(cancel).toHaveFocus());
      await user.click(cancel);
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(linkNames()).toEqual(['本番の部屋']);
      expect(deleteLinkAction).not.toHaveBeenCalled();

      const reopened = await openDelete(user);
      await user.click(
        within(reopened).getByRole('button', { name: '削除する' }),
      );
      expect(deleteLinkAction).toHaveBeenCalledExactlyOnceWith(link.linkId, id);
      await detail.refresh({ links: [] });
      await waitFor(() => expect(reopened).not.toBeInTheDocument());
      expect(linkNames()).toEqual([]);
    },
  );

  it(
    '追加に失敗すると、入力とエラーをダイアログに残し、仮に加えたリンクは消える',
    { meta: { criteria: ['sessions.detail.error.link-add-keeps-input'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(upsertLinkAction);
      await openAsManager({ links: [link] });
      const dialog = await openDialog(user, 'リンクを追加', 'リンクを追加');
      const input = { url: 'https://discord.gg/new', label: '連絡用' };
      await chooseType(user, dialog, 'その他');
      const { urlInput, labelInput } = await fill(user, dialog, input);
      await user.click(within(dialog).getByRole('button', { name: '追加' }));
      await waitFor(() =>
        expect(linkNames()).toEqual(['本番の部屋', '連絡用']),
      );

      await save.respond(failed());
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      // 閉じる途中も DOM には残るので、開いた状態かで見る
      expect(dialog).toHaveAttribute('data-state', 'open');
      expect(
        within(dialog).getByRole('combobox', { name: 'リンクタイプ' }),
      ).toHaveTextContent('その他');
      expect(urlInput).toHaveValue(input.url);
      expect(labelInput).toHaveValue(input.label);
      await waitFor(() => expect(linkNames()).toEqual(['本番の部屋']));
    },
  );

  it(
    '編集に失敗すると、入力とエラーをダイアログに残し、欄のリンクは編集前に戻る',
    { meta: { criteria: ['sessions.detail.error.link-edit-keeps-input'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(upsertLinkAction);
      await openAsManager({ links: [link] });
      const dialog = await openDialog(user, '本番の部屋を編集', 'リンクを編集');
      const input = { url: 'https://ccfolia.com/rooms/b', label: '予備の部屋' };
      await chooseType(user, dialog, 'その他');
      const { urlInput, labelInput } = await fill(user, dialog, input);
      await user.click(within(dialog).getByRole('button', { name: '更新' }));
      await waitFor(() => expect(linkNames()).toEqual(['予備の部屋']));

      await save.respond(failed());
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      // 閉じる途中も DOM には残るので、開いた状態かで見る
      expect(dialog).toHaveAttribute('data-state', 'open');
      expect(
        within(dialog).getByRole('combobox', { name: 'リンクタイプ' }),
      ).toHaveTextContent('その他');
      expect(urlInput).toHaveValue(input.url);
      expect(labelInput).toHaveValue(input.label);
      await waitFor(() => expect(linkNames()).toEqual(['本番の部屋']));
      expect(
        tools().getByRole('link', { name: '本番の部屋', hidden: true }),
      ).toHaveAttribute('href', link.url);
    },
  );

  it(
    '削除に失敗すると、確認のダイアログにエラーを表示し、リンクは欄に戻る',
    { meta: { criteria: ['sessions.detail.error.link-delete-restores'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(deleteLinkAction);
      await openAsManager({ links: [link] });
      const dialog = await openDelete(user);
      await user.click(
        within(dialog).getByRole('button', { name: '削除する' }),
      );
      await waitFor(() => expect(linkNames()).toEqual([]));

      await save.respond(failed());
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      // 閉じる途中も DOM には残るので、開いた状態かで見る
      expect(dialog).toHaveAttribute('data-state', 'open');
      await waitFor(() => expect(linkNames()).toEqual(['本番の部屋']));
    },
  );
});

describe('GMメモの編集', () => {
  const memo = () => region('GMメモ');
  const openMemo = () => openAsManager({ sessionMemo: '犯人は執事' });
  const rewrite = async (
    user: ReturnType<typeof userEvent.setup>,
    text: string,
  ) => {
    await user.click(memo().getByRole('button', { name: 'GMメモを編集' }));
    const input = memo().getByRole('textbox', { name: 'GMメモ' });
    expect(input).toHaveValue('犯人は執事');
    await user.clear(input);
    await user.type(input, text);
    return input;
  };

  it(
    '入力中は文字数を表示し、保存すると応答を待たずに欄の文が変わる',
    { meta: { criteria: ['sessions.detail.memo.edit'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(updateMemoAction);
      const detail = await openMemo();
      await rewrite(user, '導入は短めに');
      expect(memo().getByText('6 / 2000')).toBeVisible();
      await user.click(memo().getByRole('button', { name: '保存' }));
      expect(await memo().findByText('導入は短めに')).toBeVisible();
      expect(memo().queryByRole('textbox')).toBeNull();
      expect(updateMemoAction).toHaveBeenCalledExactlyOnceWith(
        id,
        '導入は短めに',
      );

      await detail.refresh({ sessionMemo: '導入は短めに' });
      await save.respond(ok(undefined));
      expect(memo().getByText('導入は短めに')).toBeVisible();
      expect(memo().queryByRole('textbox')).toBeNull();
    },
  );

  it(
    '保存に失敗すると、入力欄は書いた文を保ったまま開いていて、エラーを表示する',
    { meta: { criteria: ['sessions.detail.error.memo-keeps-input'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(updateMemoAction).mockResolvedValue(failed());
      await openMemo();
      await rewrite(user, '導入は短めに');
      await user.click(memo().getByRole('button', { name: '保存' }));

      expect(await memo().findByRole('alert')).toHaveTextContent(FAILED);
      await waitFor(() =>
        expect(memo().getByRole('button', { name: '保存' })).toHaveFocus(),
      );
      expect(memo().getByRole('textbox')).toHaveValue('導入は短めに');
    },
  );
});
