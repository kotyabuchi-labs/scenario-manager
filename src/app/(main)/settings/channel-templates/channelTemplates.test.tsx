import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { equals } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { appSettingsArgs } from '../__mocks__/settings';
import { AppSettings } from '../_components/AppSettings';
import { ChannelTemplatesEntry } from '../_components/ChannelTemplatesEntry';
import {
  cocTemplate,
  mysteryTemplate,
  sharedTemplate,
  templates,
} from './__mocks__/templates';
import {
  deleteChannelTemplateAction,
  importSharedTemplateAction,
  previewSharedTemplateAction,
  saveChannelTemplateAction,
  setTemplateSharedAction,
} from './actions';
import {
  countTemplateSessions,
  getOwnChannelTemplates,
  getSharedChannelTemplate,
} from './adapter';
import ErrorPage from './error';
import ChannelTemplatesPage from './page';

import {
  ATTEMPTS,
  loseAnswers,
  neverReach,
} from '@/__tests__/helpers/lostAnswer';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { ReactNode } from 'react';
import type { SavedChannelTemplate } from './interface';

const PATH = '/settings/channel-templates';
const USER_ID = '01HUSER0000000000000000001';

const { router, layout } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  layout: { isWide: true },
}));

vi.mock('./actions', () => ({
  saveChannelTemplateAction: vi.fn(),
  deleteChannelTemplateAction: vi.fn(),
  setTemplateSharedAction: vi.fn(),
  previewSharedTemplateAction: vi.fn(),
  importSharedTemplateAction: vi.fn(),
}));
vi.mock('./adapter', () => ({
  countTemplateSessions: vi.fn(),
  getOwnChannelTemplates: vi.fn(),
  getSharedChannelTemplate: vi.fn(),
}));
vi.mock('../actions', () => ({ updateDiscordDmPreference: vi.fn() }));
vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: '01HUSER0000000000000000001' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/components/blocks/TwoPaneLayout', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/blocks/TwoPaneLayout')
  >()),
  useTwoPaneWidth: () => layout.isWide,
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
  usePathname: () => '/settings/channel-templates',
}));

type SessionCounts = Awaited<ReturnType<typeof countTemplateSessions>>;

/** 保存されているテンプレート。保存の Action の結果に合わせて、テストが書き換える */
let stored: SavedChannelTemplate[] = [];

const loadPage = async (url: string): Promise<ReactNode> => {
  const params = Object.fromEntries(
    new URL(url, 'http://localhost').searchParams,
  );
  return (
    <AuthPromptProvider>
      {await ChannelTemplatesPage({ searchParams: Promise.resolve(params) })}
      <SystemMessage />
    </AuthPromptProvider>
  );
};

/** 画面を開く。画面の中で移った先は、サーバーから取り直して同じ画面に描き直す */
const open = async (url = PATH) => {
  const view = render(await loadPage(url));
  const visited: string[] = [];
  const move = async (href: string) => {
    visited.push(href);
    const next = await loadPage(href);
    act(() => view.rerender(next));
  };
  router.push.mockImplementation(move);
  router.replace.mockImplementation(move);
  router.refresh.mockImplementation(() => move(visited.at(-1) ?? url));
  return { user: userEvent.setup(), visited, move };
};

const templateUrl = ({ templateId }: SavedChannelTemplate) =>
  `${PATH}?template=${templateId}`;

/** リンクを押し、止められなければその先へ移る */
const follow = async (
  { move }: { move: (href: string) => Promise<void> },
  link: HTMLElement,
) => {
  const href = link.getAttribute('href') ?? '';
  // jsdom は画面を移れないので、止められなかったクリックだけを移動として扱う
  const isStopped = !fireEvent.click(link);
  if (!isStopped) await move(href);
  return isStopped;
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const link = (name: string | RegExp) => screen.getByRole('link', { name });
const templateName = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: /^テンプレートの名前/,
  });
const rows = () =>
  within(
    screen.getByRole('list', { name: '作るチャンネル（上から順に作る）' }),
  ).getAllByRole('listitem');
const rowNames = () =>
  rows().map(
    (row) => row.querySelector('[data-user-value]')?.textContent ?? '',
  );
const selectRow = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`チャンネル\\s*${name}`) });
const selectedRow = () =>
  rows()
    .find((row) => within(row).queryByRole('button', { pressed: true }))
    ?.querySelector('[data-user-value]')?.textContent;
const settings = (name: string) =>
  within(screen.getByRole('dialog', { name: `「${name}」の設定` }));
/** 設定の欄の、その人の権限の行 */
const accessOf = (panel: ReturnType<typeof settings>, role: string) =>
  within(panel.getByRole('radiogroup', { name: `${role}の権限` }));
const preview = () =>
  within(screen.getByRole('list', { name: /のときに作られるチャンネル$/ }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
const playerCount = () => screen.getByRole('spinbutton', { name: 'PLの人数' });
const save = () => button('保存する');
const undo = () => button('変更を取り消す');
/** 保存の状態。role=status（<output>）なので、文言が変わると読み上げられる */
const status = () => {
  const footer = save().parentElement?.parentElement;
  if (!footer) throw new Error('保存の段がありません');
  return within(footer).getByRole('status');
};
const ownList = () =>
  within(screen.getByRole('navigation', { name: '自分のテンプレート' }));

const DIRTY = '未保存';
const SAVED = '保存しました。次に作るチャンネルから使われます';
const SAVED_AT = '2026-12-28T03:00:00+00:00';

/** 失敗の文は処理の終わりより先に出ることがあるので、もう一度押せるまで待つ */
const idle = (target: HTMLElement) =>
  waitFor(() => expect(target).not.toHaveAttribute('aria-disabled', 'true'));
const setText = async (
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  value: string,
) => {
  await user.clear(field);
  if (value !== '') await user.type(field, value);
};

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  layout.isWide = true;
  stored = [...templates];
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(USER_ID));
  vi.mocked(getOwnChannelTemplates).mockImplementation(async () => ok(stored));
  vi.mocked(countTemplateSessions).mockResolvedValue(ok(new Map()));
  vi.mocked(saveChannelTemplateAction).mockImplementation(
    async ({ templateId }, values) => {
      const saved = {
        templateId,
        updatedAt: SAVED_AT,
        shareId: null,
        ...values,
      };
      stored = [
        saved,
        ...stored.filter((item) => item.templateId !== templateId),
      ];
      return ok({ updatedAt: SAVED_AT });
    },
  );
  vi.mocked(deleteChannelTemplateAction).mockImplementation(async (id) => {
    stored = stored.filter(({ templateId }) => templateId !== id);
    return ok(undefined);
  });
});

describe('チャンネル構成の画面を開く', () => {
  it(
    '未ログインなら、一覧の代わりにログインの案内を表示する',
    {
      meta: {
        criteria: ['profile.channel-templates.access.guest-login-required'],
      },
    },
    async () => {
      vi.mocked(getCurrentUserId).mockResolvedValue(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await open();

      const guide = within(
        screen.getByRole('region', { name: 'チャンネル構成' }),
      );
      expect(
        guide.getByText('チャンネル構成を編集するにはログインが必要です'),
      ).toBeInTheDocument();
      expect(screen.queryByText('自分のテンプレート')).toBeNull();
      expect(getOwnChannelTemplates).not.toHaveBeenCalled();
      cleanup();

      vi.mocked(getCurrentUserId).mockResolvedValue(
        err({ reason: 'unregistered', message: '登録をお願いします' }),
      );
      await open();
      expect(
        screen.getByRole('heading', { name: 'チャンネル構成' }),
      ).toBeInTheDocument();
      expect(screen.queryByText('自分のテンプレート')).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'ログイン / 新規登録' }),
      ).toBeNull();
    },
  );

  it(
    '利用者の確認や一覧の取得に失敗したら、0件の表示ではなく、失敗したことと再試行を表示する',
    {
      meta: {
        commonEvidence: [
          'channel-templates-page-failure',
          'channel-templates-retry',
        ],
      },
    },
    async () => {
      const failing = async () => {
        await expect(loadPage(PATH)).rejects.toThrow();
      };
      vi.mocked(getCurrentUserId).mockResolvedValueOnce(
        err({ reason: 'unavailable', message: '確認できませんでした' }),
      );
      await failing();
      vi.mocked(getOwnChannelTemplates).mockResolvedValueOnce(
        err(new Error('connection to 10.0.0.5 failed')),
      );
      await failing();

      const retry = vi.fn();
      render(
        <ErrorPage
          error={new Error('connection to 10.0.0.5 failed')}
          retry={retry}
        />,
      );
      expect(screen.getByRole('alert')).toHaveTextContent(
        'チャンネル構成を取得できませんでした',
      );
      expect(screen.queryByText(/10\.0\.0\.5/)).toBeNull();
      expect(
        screen.queryByText('自分のテンプレートはまだありません'),
      ).toBeNull();
      await userEvent.click(button('再試行'));
      expect(retry).toHaveBeenCalled();
    },
  );
});

describe('入口と一覧', () => {
  it(
    'アプリ設定の「チャンネル構成」から移れ、「アプリ設定に戻る」で戻れる',
    {
      meta: {
        criteria: [
          'profile.channel-templates.list.entry',
          'profile.channel-templates.list.entry-count',
          'profile.channel-templates.list.back',
        ],
      },
    },
    async () => {
      render(
        <AuthPromptProvider>
          <AppSettings {...appSettingsArgs} />
        </AuthPromptProvider>,
      );
      const entry = within(
        screen.getByRole('region', { name: 'チャンネル構成' }),
      );
      expect(
        entry.getByRole('link', { name: 'テンプレートを編集' }),
      ).toHaveAttribute('href', PATH);
      expect(entry.getByText('2件')).toHaveTextContent(
        '自分のテンプレート 2件',
      );
      cleanup();

      render(<ChannelTemplatesEntry templateCount={null} />);
      expect(link('テンプレートを編集')).toBeVisible();
      expect(screen.queryByText(/件$/)).toBeNull();
      cleanup();

      await open();
      expect(link('アプリ設定に戻る')).toHaveAttribute('href', '/settings');
    },
  );

  it(
    '自分のテンプレートが、名前・種類の数・PL別の有無とともに並び、押すとその内容が編集の欄に出る',
    {
      meta: {
        criteria: [
          'profile.channel-templates.list.own',
          'profile.channel-templates.list.select',
        ],
      },
    },
    async () => {
      const page = await open();
      expect(
        ownList()
          .getAllByRole('link')
          .map((item) => item.textContent),
      ).toEqual([
        'いつもの CoC 卓8種類・PL別あり',
        'マダミス 6人用2種類・PL別なし',
      ]);
      expect(
        screen.getByRole('heading', { name: 'チャンネル構成' }).parentElement,
      ).toHaveTextContent('チャンネル構成2件');

      await follow(page, link(/マダミス 6人用/));
      expect(page.visited).toEqual([templateUrl(mysteryTemplate)]);
      expect(templateName()).toHaveValue('マダミス 6人用');
      expect(rowNames()).toEqual(['一般', '全体会議']);
      expect(link(/マダミス 6人用/)).toHaveAttribute('aria-current', 'page');
      expect(link(/いつもの CoC 卓/)).not.toHaveAttribute('aria-current');

      // 別のテンプレートを選ぶと、前の内容は残らない
      await follow(page, link(/いつもの CoC 卓/));
      expect(templateName()).toHaveValue('いつもの CoC 卓');
      expect(rows()).toHaveLength(8);
    },
  );

  it(
    '既定のテンプレートは説明と「複製」だけが並び、編集と削除はできない',
    { meta: { criteria: ['profile.channel-templates.list.presets'] } },
    async () => {
      await open();
      const presets = within(
        screen.getByRole('list', { name: '既定のテンプレート' }),
      ).getAllByRole('listitem');
      expect(presets.map((item) => item.textContent)).toEqual([
        '標準一般・共通情報・PC別・観戦・解説・VC2つ複製',
        'シンプル一般・PC別・VC1つ複製',
        'テキストのみ一般・共通情報・PC別複製',
      ]);
      expect(
        presets.flatMap((item) => [
          ...within(item).queryAllByRole('button'),
          ...within(item)
            .getAllByRole('link')
            .map((copy) => copy.getAttribute('aria-label')),
        ]),
      ).toEqual(['標準を複製', 'シンプルを複製', 'テキストのみを複製']);
    },
  );

  it(
    '自分のテンプレートが無ければ、無いことと、複製か新規で作れることを表示する',
    { meta: { criteria: ['profile.channel-templates.list.none-yet'] } },
    async () => {
      stored = [];
      await open();
      expect(
        screen.getByText('自分のテンプレートはまだありません'),
      ).toBeInTheDocument();
      expect(link('標準を複製')).toBeInTheDocument();
      expect(link('新しいテンプレートを作る')).toBeInTheDocument();
    },
  );

  it(
    '一覧に無いテンプレートの URL を開くと「テンプレートが見つかりません」を表示し、一覧は使える',
    { meta: { criteria: ['profile.channel-templates.list.not-found'] } },
    async () => {
      // 消したものも他人のものも、本人の一覧には入らない
      const page = await open(`${PATH}?template=01KDHOTHERUSERSTEMPLATE000`);
      expect(
        screen.getByText('テンプレートが見つかりません'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('textbox', { name: /テンプレートの名前/ }),
      ).toBeNull();
      await follow(page, link(/マダミス 6人用/));
      expect(templateName()).toHaveValue('マダミス 6人用');
    },
  );

  it(
    '20件あると、作る操作と複製の代わりに、上限に達していて消すと作れることを表示する',
    { meta: { criteria: ['profile.channel-templates.error.limit-reached'] } },
    async () => {
      const fill = (count: number) =>
        Array.from({ length: count }, (_, index) => ({
          ...mysteryTemplate,
          templateId: `template-${index}`,
        }));
      stored = fill(20);
      await open();
      expect(
        screen.getByText(
          'テンプレートは20件までです。使わないものを削除すると、新しく作れます。',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: '新しいテンプレートを作る' }),
      ).toBeNull();
      expect(screen.queryByRole('link', { name: /を複製$/ })).toBeNull();
      cleanup();

      stored = fill(19);
      await open();
      expect(link('新しいテンプレートを作る')).toBeInTheDocument();
      expect(screen.queryByText(/テンプレートは20件まで/)).toBeNull();
    },
  );
});

describe('作成と複製', () => {
  it(
    '「新しいテンプレートを作る」で、名前が空で「一般」だけの、まだ保存していない編集が始まる',
    { meta: { criteria: ['profile.channel-templates.create.new'] } },
    async () => {
      const page = await open();
      await follow(page, link('新しいテンプレートを作る'));
      expect(
        screen.getByRole('heading', { name: '新しいテンプレート' }),
      ).toBeInTheDocument();
      expect(templateName()).toHaveValue('');
      expect(rows().map((row) => row.textContent)).toEqual(['一般PL全員 編集']);
      expect(status()).toHaveTextContent(DIRTY);
      expect(ownList().getAllByRole('link')).toHaveLength(2);
      expect(
        screen.queryByRole('button', { name: 'このテンプレートを削除' }),
      ).toBeNull();

      // 名前の欄を触る前は誤りにせず、保存を押したときに知らせる
      expect(templateName()).toHaveAttribute('aria-invalid', 'false');
      await page.user.click(save());
      await waitFor(() =>
        expect(templateName()).toHaveAccessibleDescription(
          'テンプレートの名前を入力してください',
        ),
      );
      expect(templateName()).toHaveFocus();
      expect(saveChannelTemplateAction).not.toHaveBeenCalled();
    },
  );

  it(
    '既定のテンプレートの「複製」で、同じチャンネルが入った「〇〇のコピー」の編集が始まり、そのまま保存すると一覧に加わる',
    {
      meta: {
        criteria: [
          'profile.channel-templates.create.duplicate',
          'profile.channel-templates.create.save#shown-at-once',
        ],
      },
    },
    async () => {
      const page = await open();
      await follow(page, link('標準を複製'));
      expect(templateName()).toHaveValue('標準のコピー');
      expect(rowNames()).toEqual([
        '一般',
        '共通情報',
        'PC1, PC2 …',
        '観戦',
        '解説',
        '全体会議',
        '密談場所1',
      ]);
      expect(ownList().getAllByRole('link')).toHaveLength(2);

      await page.user.click(selectRow('解説'));
      await page.user.click(save());
      expect(await screen.findByText(SAVED)).toBe(status());
      const [created] = stored;
      expect(created?.name).toBe('標準のコピー');
      expect(created?.channels).toHaveLength(7);
      await waitFor(() =>
        expect(page.visited.at(-1)).toBe(
          `${PATH}?template=${created?.templateId}`,
        ),
      );
      expect(ownList().getAllByRole('link')[0]).toHaveTextContent(
        '標準のコピー7種類・PL別あり',
      );
      // 編集の欄は作り直されず、選んでいたチャンネルと保存の知らせが残る
      expect(selectedRow()).toBe('解説');
      expect(status()).toHaveTextContent(SAVED);
      expect(button('このテンプレートを削除')).toBeInTheDocument();

      // 続けて直して保存すると、2つ目を作らずに同じテンプレートを書き換える
      await setText(page.user, templateName(), '標準の写し');
      await page.user.click(save());
      await waitFor(() => expect(stored[0]?.name).toBe('標準の写し'));
      expect(stored).toHaveLength(3);
      expect(vi.mocked(saveChannelTemplateAction).mock.calls[1]?.[0]).toEqual({
        templateId: created?.templateId,
        updatedAt: SAVED_AT,
      });
    },
  );

  it('保存したあと、もう一度同じものを複製すると、別の新しい編集が始まる', async () => {
    const page = await open(`${PATH}?from=standard`);
    await page.user.click(save());
    await waitFor(() => expect(stored).toHaveLength(3));
    await waitFor(() => expect(status()).toHaveTextContent(SAVED));

    await follow(page, link('標準を複製'));
    expect(templateName()).toHaveValue('標準のコピー');
    expect(status()).toHaveTextContent(DIRTY);

    // 2つ目の保存でも、編集の欄は作り直されない
    router.replace.mockImplementationOnce(async (href: string) => {
      // URL が変わるまでに、保存の知らせが先に描かれる
      await screen.findByText(SAVED);
      await page.move(href);
    });
    await page.user.click(selectRow('観戦'));
    await page.user.click(save());
    await waitFor(() => expect(stored).toHaveLength(4));
    await waitFor(() =>
      expect(page.visited.at(-1)).toBe(
        `${PATH}?template=${stored[0]?.templateId}`,
      ),
    );
    expect(selectedRow()).toBe('観戦');
    expect(status()).toHaveTextContent(SAVED);
  });

  it('保存を待つ間に別の画面へ移っていたら、保存が終わっても引き戻さない', async () => {
    const page = await open(`${PATH}?from=simple`);
    const { promise, resolve } =
      Promise.withResolvers<
        Awaited<ReturnType<typeof saveChannelTemplateAction>>
      >();
    vi.mocked(saveChannelTemplateAction).mockReturnValueOnce(promise);
    await page.user.click(save());
    await follow(page, link(/マダミス 6人用/));
    await act(async () => resolve(ok({ updatedAt: SAVED_AT })));
    expect(page.visited).toEqual([templateUrl(mysteryTemplate)]);
    expect(templateName()).toHaveValue('マダミス 6人用');
  });

  it('先に保存されていた内容を読み込むと、保存したテンプレートの URL に移る', async () => {
    const page = await open(`${PATH}?from=simple`);
    vi.mocked(saveChannelTemplateAction).mockImplementationOnce(
      async ({ templateId }) => {
        const latest = { ...mysteryTemplate, templateId, name: '届いていた卓' };
        stored = [latest, ...stored];
        return err({ message: '別の画面で変更されました', latest });
      },
    );
    await page.user.click(save());
    await page.user.click(
      await screen.findByRole('button', { name: '最新の内容を読み込む' }),
    );
    expect(page.visited).toEqual([`${PATH}?template=${stored[0]?.templateId}`]);
    await waitFor(() =>
      expect(link(/届いていた卓/)).toHaveAttribute('aria-current', 'page'),
    );
    expect(templateName()).toHaveValue('届いていた卓');
  });
});

describe('チャンネルの編集', () => {
  const openCoc = () => open(templateUrl(cocTemplate));

  it(
    '足したチャンネルは、PL全員が編集でき観戦者には見えないものとして最後に加わり、設定の欄に選ばれる',
    { meta: { criteria: ['profile.channel-templates.edit.add'] } },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(button('テキストチャンネルを足す'));
      expect(rows().at(-1)).toHaveTextContent(/^新しいチャンネルPL全員 編集$/);
      expect(selectedRow()).toBe('新しいチャンネル');
      expect(
        settings('新しいチャンネル').getByRole('radio', { name: 'テキスト' }),
      ).toBeChecked();

      await user.click(button('ボイスチャンネルを足す'));
      expect(rowNames()).toEqual([
        '一般',
        '全体会議',
        '新しいチャンネル',
        '新しいボイス',
      ]);
      expect(rows().at(-1)).toHaveTextContent(/^新しいボイスPL全員 編集$/);
      expect(
        settings('新しいボイス').getByRole('radio', { name: 'ボイス' }),
      ).toBeChecked();
    },
  );

  it(
    '削除すると並びから消えて隣が選ばれ、最後の1つは消せない',
    {
      meta: {
        criteria: [
          'profile.channel-templates.edit.remove',
          'profile.channel-templates.edit.remove-last',
        ],
      },
    },
    async () => {
      const { user } = await openCoc();
      await user.click(selectRow('観戦'));
      await user.click(button('観戦を削除'));
      expect(rowNames()).not.toContain('観戦');
      expect(selectedRow()).toBe('全体会議');
      expect(selectRow('全体会議')).toHaveFocus();

      // 選んでいるものより前を消しても、選んだチャンネルは変わらない
      await user.click(button('一般を削除'));
      expect(selectedRow()).toBe('全体会議');

      // 最後のものを消すと、その前が選ばれる
      await user.click(selectRow('密談場所1'));
      await user.click(button('密談場所1を削除'));
      expect(selectedRow()).toBe('密談 PC1・PC2');
      cleanup();

      const other = await open(templateUrl(mysteryTemplate));
      await other.user.click(button('全体会議を削除'));
      const last = button('一般を削除');
      expect(last).toHaveAttribute('aria-disabled', 'true');
      await other.user.click(last);
      expect(rowNames()).toEqual(['一般']);
    },
  );

  it(
    '「上へ」「下へ」で1つずつ入れ替わり、端では動かず、動かした位置が読み上げられる',
    {
      meta: {
        criteria: [
          'profile.channel-templates.edit.reorder-buttons',
          'profile.channel-templates.a11y.reorder-announced',
        ],
      },
    },
    async () => {
      const { user } = await openCoc();
      await user.click(selectRow('一般'));
      expect(button('上へ')).toHaveAttribute('aria-disabled', 'true');
      expect(button('下へ')).toHaveAttribute('aria-disabled', 'false');
      await user.click(button('上へ'));
      expect(rowNames()[0]).toBe('一般');

      await user.click(button('下へ'));
      expect(rowNames().slice(0, 3)).toEqual([
        '共通情報',
        '一般',
        'PC1, PC2 …',
      ]);
      expect(selectedRow()).toBe('一般');
      expect(screen.getByText('並び 2 / 8')).toBeInTheDocument();
      expect(
        screen.getAllByRole('status').map((element) => element.textContent),
      ).toContain('「一般」を8個中2番目に動かしました');

      await user.click(button('上へ'));
      expect(rowNames()[0]).toBe('一般');
      await user.click(selectRow('密談場所1'));
      expect(button('下へ')).toHaveAttribute('aria-disabled', 'true');
      await user.click(button('下へ'));
      expect(rowNames().at(-1)).toBe('密談場所1');
    },
  );

  it('並べ替えのつまみは、キーボードでは止まらず、読み上げの対象にもしない', async () => {
    await openCoc();
    const handles = rows().map((row) => row.firstElementChild);
    // ドラッグの部品は、描いたあとの予約した処理で属性を付ける
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    for (const handle of handles) {
      expect(handle).toHaveAttribute('aria-hidden', 'true');
      expect(handle).not.toHaveAttribute('tabindex');
      expect(handle).not.toHaveAttribute('role');
    }
  });

  it(
    '設定の欄に選んだチャンネルの内容が出て、変えると並びと見本に反映される',
    { meta: { criteria: ['profile.channel-templates.edit.settings'] } },
    async () => {
      const { user } = await openCoc();
      await user.click(selectRow('共通情報'));
      const shared = settings('共通情報');
      expect(shared.getByRole('textbox', { name: /^名前/ })).toHaveValue(
        '共通情報',
      );
      expect(
        shared.getByRole('switch', { name: 'PLの数だけ作る' }),
      ).not.toBeChecked();
      expect(
        accessOf(shared, 'PL').getByRole('radio', { name: '閲覧' }),
      ).toBeChecked();
      expect(
        accessOf(shared, '観戦者').getByRole('radio', { name: '非表示' }),
      ).toBeChecked();
      expect(shared.getByRole('radio', { name: 'PL全員' })).toBeChecked();

      await setText(
        user,
        shared.getByRole('textbox', { name: /^名前/ }),
        'Shared Info',
      );
      const renamed = settings('Shared Info');
      await user.click(renamed.getByText('ボイス'));
      await user.click(accessOf(renamed, 'PL').getByText('編集'));
      expect(rows()[1]).toHaveTextContent('Shared InfoPL全員 編集');
      expect(
        within(rows()[1] as HTMLElement).getByRole('img', {
          name: 'ボイスチャンネル',
        }),
      ).toBeInTheDocument();
      expect(preview()).toContain('Shared InfoPL全員 編集');
    },
  );

  it(
    '名前の欄の下に、Discord での名前と文字数を、入力に合わせて表示する',
    { meta: { criteria: ['profile.channel-templates.edit.discord-name'] } },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      const name = () => screen.getByRole('textbox', { name: /^名前/ });

      await setText(user, name(), 'PC Memo');
      expect(name()).toHaveAccessibleDescription(
        /^Discordでの表示.*pc-memo\s*7 \/ 100$/,
      );

      await user.click(screen.getByRole('switch', { name: 'PLの数だけ作る' }));
      expect(name()).toHaveAccessibleDescription(/pc-memo1/);
      expect(
        screen.getByRole('switch', { name: 'PLの数だけ作る' }),
      ).toHaveAccessibleDescription('PC Memo1、PC Memo2、PC Memo3 …');

      await user.click(settings('PC Memo').getByText('ボイス'));
      expect(name()).toHaveAccessibleDescription(/PC Memo1/);

      await user.clear(name());
      expect(name()).toHaveAccessibleDescription(/0 \/ 100$/);
    },
  );

  it(
    '権限は PL と観戦者のそれぞれで3つから選べ、並びには見られる人とできることが出る',
    {
      meta: {
        criteria: [
          'profile.channel-templates.edit.access-by-role',
          'profile.channel-templates.edit.access-pills',
        ],
      },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      const general = settings('一般');
      const players = accessOf(general, 'PL');
      const spectators = accessOf(general, '観戦者');
      for (const role of [players, spectators]) {
        expect(role.getAllByRole('radio')).toHaveLength(3);
        for (const name of ['編集', '閲覧', '非表示']) {
          expect(role.getByRole('radio', { name })).toBeEnabled();
        }
      }

      await user.click(spectators.getByText('閲覧'));
      expect(rows()[0]).toHaveTextContent(/^一般PL全員 編集観戦者 閲覧$/);
      await user.click(players.getByText('閲覧'));
      await user.click(spectators.getByText('編集'));
      expect(rows()[0]).toHaveTextContent(/^一般PL全員 閲覧観戦者 編集$/);
      await user.click(players.getByText('非表示'));
      expect(rows()[0]).toHaveTextContent(/^一般観戦者 編集$/);
      expect(spectators.getByRole('radio', { name: '編集' })).toBeChecked();
    },
  );

  it(
    'PL と観戦者の両方を非表示にすると、権限の欄と並びに「GMのみ」と出る',
    { meta: { criteria: ['profile.channel-templates.edit.keeper-only'] } },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      const access = within(
        settings('一般').getByRole('group', { name: '権限' }),
      );
      expect(access.queryByText('GMのみ')).toBeNull();
      await user.click(accessOf(settings('一般'), 'PL').getByText('非表示'));
      expect(access.getByText('GMのみ')).toBeInTheDocument();
      expect(rows()[0]).toHaveTextContent(/^一般GMのみ$/);
    },
  );

  it(
    'PL に見せる間は対象を選べ、「特定のPC」では PC1〜PC8 を複数選べる。非表示から戻すと、選んでいた対象に戻る',
    {
      meta: {
        criteria: [
          'profile.channel-templates.edit.target',
          'profile.channel-templates.edit.pick-pcs',
        ],
      },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      const general = settings('一般');
      const targetField = () =>
        general.queryByRole('radiogroup', { name: '対象のPL' });
      const target = within(
        general.getByRole('radiogroup', { name: '対象のPL' }),
      );
      expect(target.getAllByRole('radio')).toHaveLength(2);

      await user.click(target.getByText('特定のPC'));
      const pcs = within(general.getByRole('group', { name: '対象のPC' }));
      expect(pcs.getAllByRole('button').map((pc) => pc.textContent)).toEqual([
        'PC1',
        'PC2',
        'PC3',
        'PC4',
        'PC5',
        'PC6',
        'PC7',
        'PC8',
      ]);
      await user.click(pcs.getByRole('button', { name: 'PC3' }));
      await user.click(pcs.getByRole('button', { name: 'PC1' }));
      expect(pcs.getByRole('button', { name: 'PC1' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(rows()[0]).toHaveTextContent('一般PC1・PC3 編集');

      await user.click(accessOf(general, 'PL').getByText('非表示'));
      expect(targetField()).toBeNull();
      await user.click(accessOf(general, 'PL').getByText('閲覧'));
      expect(targetField()).toBeInTheDocument();
      expect(rows()[0]).toHaveTextContent('一般PC1・PC3 閲覧');
    },
  );

  it(
    '「PLの数だけ作る」の間は行が「担当のPL」になって対象が消え、観戦者とそれぞれに選べる。外すと元の対象に戻る',
    {
      meta: { criteria: ['profile.channel-templates.edit.per-player-roles'] },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      const general = settings('一般');
      await user.click(general.getByText('特定のPC'));
      await user.click(general.getByRole('button', { name: 'PC2' }));
      const perPlayer = general.getByRole('switch', {
        name: 'PLの数だけ作る',
      });
      await user.click(perPlayer);

      expect(rows()[0]).toHaveTextContent(
        /^一般1, 一般2 …PLの数だけ担当のPL 編集$/,
      );
      expect(
        general.queryByRole('radiogroup', { name: '対象のPL' }),
      ).toBeNull();
      expect(
        general.queryByRole('radiogroup', { name: 'PLの権限' }),
      ).toBeNull();
      for (const role of ['担当のPL', '観戦者']) {
        expect(accessOf(general, role).getAllByRole('radio')).toHaveLength(3);
      }
      await user.click(accessOf(general, '担当のPL').getByText('閲覧'));
      await user.click(accessOf(general, '観戦者').getByText('編集'));
      expect(rows()[0]).toHaveTextContent('担当のPL 閲覧観戦者 編集');

      await user.click(perPlayer);
      expect(rows()[0]).toHaveTextContent(/^一般PC2 閲覧観戦者 編集$/);
    },
  );

  it(
    '見本は2人で始まり、入力した人数で作られるチャンネルが並ぶ。空や範囲の外の間は変わらない',
    { meta: { criteria: ['profile.channel-templates.edit.preview'] } },
    async () => {
      const { user } = await openCoc();
      const two = [
        '一般PL全員 編集',
        '共通情報PL全員 閲覧',
        'pc1PC1 編集',
        'pc2PC2 編集',
        'ho1PC1 閲覧',
        'ho2PC2 閲覧',
        '観戦PL全員 編集観戦者 編集',
        '全体会議PL全員 編集観戦者 編集',
        '密談 PC1・PC2PC1・PC2 編集',
        '密談場所1PL全員 編集',
      ];
      expect(playerCount()).toHaveValue('2');
      expect(preview()).toEqual(two);

      await user.clear(playerCount());
      expect(preview()).toEqual(two);
      await user.type(playerCount(), '9');
      expect(preview()).toEqual(two);

      await setText(user, playerCount(), '1');
      expect(preview()).toEqual([
        '一般PL全員 編集',
        '共通情報PL全員 閲覧',
        'pc1PC1 編集',
        'ho1PC1 閲覧',
        '観戦PL全員 編集観戦者 編集',
        '全体会議PL全員 編集観戦者 編集',
        '密談 PC1・PC2PC1 編集PC2 該当なし',
        '密談場所1PL全員 編集',
      ]);

      // テキストの名前は Discord での形にする
      await user.click(selectRow('一般'));
      await setText(
        user,
        settings('一般').getByRole('textbox', { name: /^名前/ }),
        'Main Room',
      );
      expect(preview()[0]).toBe('main-roomPL全員 編集');
    },
  );

  it(
    'PLが8人のときに作られる数と上限が出て、チャンネルを変えるたびに変わる',
    { meta: { criteria: ['profile.channel-templates.edit.count'] } },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      expect(
        screen.getByText('PLが8人のとき 2 / 25 チャンネル'),
      ).toBeInTheDocument();
      await user.click(selectRow('一般'));
      await user.click(
        settings('一般').getByRole('switch', { name: 'PLの数だけ作る' }),
      );
      expect(
        screen.getByText('PLが8人のとき 9 / 25 チャンネル'),
      ).toBeInTheDocument();
      await user.click(button('テキストチャンネルを足す'));
      expect(
        screen.getByText('PLが8人のとき 10 / 25 チャンネル'),
      ).toBeInTheDocument();
    },
  );
});

describe('保存と取り消し', () => {
  it(
    '何も変えていない間は押しても何も起きず、変えると押せるようになり、「変更を取り消す」で元に戻る',
    {
      meta: {
        criteria: [
          'profile.channel-templates.save.unchanged',
          'profile.channel-templates.save.unsaved',
          'profile.channel-templates.save.reset',
        ],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      expect(status()).toBeEmptyDOMElement();
      for (const control of [save(), undo()]) {
        expect(control).toHaveAttribute('aria-disabled', 'true');
        await user.click(control);
      }
      expect(saveChannelTemplateAction).not.toHaveBeenCalled();

      await setText(user, templateName(), '新しい卓');
      await user.click(button('一般を削除'));
      await user.click(selectRow('共通情報'));
      await user.click(button('下へ'));
      expect(status()).toHaveTextContent(DIRTY);
      expect(save()).toHaveAttribute('aria-disabled', 'false');

      await user.click(undo());
      expect(templateName()).toHaveValue('いつもの CoC 卓');
      expect(rowNames()).toEqual([
        '一般',
        '共通情報',
        'PC1, PC2 …',
        'HO1, HO2 …',
        '観戦',
        '全体会議',
        '密談 PC1・PC2',
        '密談場所1',
      ]);
      expect(status()).toBeEmptyDOMElement();
    },
  );

  it(
    '保存している間は重ねて送れず、成功すると保存したことが出る。保存を待つ間に直した内容は未保存の変更として残る',
    {
      meta: {
        criteria: ['profile.channel-templates.save.success#shown-at-once'],
        commonEvidence: ['channel-templates-save-pending'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof saveChannelTemplateAction>>
        >();
      vi.mocked(saveChannelTemplateAction).mockReturnValueOnce(promise);

      await setText(user, templateName(), '新しい卓 ');
      await user.click(save());
      await waitFor(() =>
        expect(status()).toHaveTextContent('テンプレートを保存しています'),
      );
      await user.click(save());
      expect(saveChannelTemplateAction).toHaveBeenCalledTimes(1);
      expect(saveChannelTemplateAction).toHaveBeenCalledWith(
        {
          templateId: cocTemplate.templateId,
          updatedAt: cocTemplate.updatedAt,
        },
        { name: '新しい卓', channels: cocTemplate.channels },
      );
      await act(async () => resolve(ok({ updatedAt: SAVED_AT })));
      expect(await screen.findByText(SAVED)).toBe(status());
      expect(undo()).toHaveAttribute('aria-disabled', 'true');

      const second =
        Promise.withResolvers<
          Awaited<ReturnType<typeof saveChannelTemplateAction>>
        >();
      vi.mocked(saveChannelTemplateAction).mockReturnValueOnce(second.promise);
      await setText(user, templateName(), '夜の卓');
      await user.click(save());
      await user.type(templateName(), '2');
      await act(async () => second.resolve(ok({ updatedAt: SAVED_AT })));
      await waitFor(() => expect(status()).toHaveTextContent(DIRTY));
      expect(templateName()).toHaveValue('夜の卓2');
      await user.click(undo());
      expect(templateName()).toHaveValue('夜の卓');
    },
  );

  it('保存を待つ間に変更を元へ戻すと、保存した内容と違うので未保存の変更として残る', async () => {
    const { user } = await open(templateUrl(mysteryTemplate));
    const { promise, resolve } =
      Promise.withResolvers<
        Awaited<ReturnType<typeof saveChannelTemplateAction>>
      >();
    vi.mocked(saveChannelTemplateAction).mockReturnValueOnce(promise);
    const perPlayer = () =>
      screen.getByRole('switch', { name: 'PLの数だけ作る' });
    await user.click(selectRow('一般'));
    await user.click(perPlayer());
    await user.click(save());
    await user.click(selectRow('一般'));
    await user.click(perPlayer());
    await act(async () => resolve(ok({ updatedAt: SAVED_AT })));
    await waitFor(() => expect(status()).toHaveTextContent(DIRTY));
    expect(perPlayer()).not.toBeChecked();
    expect(save()).toHaveAttribute('aria-disabled', 'false');
  });

  it(
    '未保存の変更があるまま離れる操作をすると確認が出て、やめると編集の内容が残る',
    {
      meta: { criteria: ['profile.channel-templates.save.leave-confirm'] },
    },
    async () => {
      const page = await open(templateUrl(cocTemplate));
      const { user } = page;
      // 変えていなければ、確かめずに移る
      expect(await follow(page, link(/マダミス 6人用/))).toBe(false);
      await setText(user, templateName(), '直しかけの卓');

      for (const name of [
        /いつもの CoC 卓/,
        '新しいテンプレートを作る',
        '標準を複製',
        'アプリ設定に戻る',
      ]) {
        expect(await follow(page, link(name))).toBe(true);
        const dialog = await screen.findByRole('alertdialog', {
          name: '保存していない変更があります',
        });
        await user.click(
          within(dialog).getByRole('button', { name: 'キャンセル' }),
        );
        await waitFor(() =>
          expect(screen.queryByRole('alertdialog')).toBeNull(),
        );
        expect(templateName()).toHaveValue('直しかけの卓');
      }

      await follow(page, link(/いつもの CoC 卓/));
      await user.click(
        await screen.findByRole('button', { name: '変更を捨てて移動' }),
      );
      await waitFor(() =>
        expect(templateName()).toHaveValue('いつもの CoC 卓'),
      );
    },
  );
});

describe('削除', () => {
  it(
    '選んでいるセッションがあれば、その件数と「標準」に変わることを確認に示す',
    {
      meta: { criteria: ['sessions.channel-template.delete.used-count'] },
    },
    async () => {
      const describeDeletion = async (counts: SessionCounts) => {
        vi.mocked(countTemplateSessions).mockResolvedValue(counts);
        const { user } = await open(templateUrl(cocTemplate));
        await user.click(button('このテンプレートを削除'));
        const dialog = await screen.findByRole('alertdialog');
        const text = dialog.textContent;
        cleanup();
        return text;
      };
      const { templateId } = cocTemplate;

      expect(await describeDeletion(ok(new Map([[templateId, 2]])))).toContain(
        'このテンプレートを選んでいる2件のセッションは「標準」に変わります',
      );
      expect(
        await describeDeletion(ok(new Map([[mysteryTemplate.templateId, 3]]))),
      ).not.toContain('セッション');
      // 件数を取得できなくても、0件とは言わず、画面と削除は使える
      expect(
        await describeDeletion(err(new Error('relation is down'))),
      ).toContain(
        'このテンプレートを選んでいるセッションは「標準」に変わります',
      );
    },
  );

  it(
    '確認でテンプレートの名前と、作成済みのチャンネルが変わらないことを示し、やめると残る。消すと一覧に移って見出しにフォーカスする',
    {
      meta: {
        criteria: [
          'profile.channel-templates.delete.confirm',
          'profile.channel-templates.delete.done#shown-at-once',
        ],
      },
    },
    async () => {
      const page = await open(templateUrl(cocTemplate));
      const { user } = page;
      await setText(user, templateName(), '直しかけの卓');
      await user.click(button('このテンプレートを削除'));
      const dialog = await screen.findByRole('alertdialog', {
        name: '「いつもの CoC 卓」を削除しますか？',
      });
      expect(dialog).toHaveTextContent('作成済みのチャンネルは変わりません');
      await user.click(
        within(dialog).getByRole('button', { name: 'キャンセル' }),
      );
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(deleteChannelTemplateAction).not.toHaveBeenCalled();
      expect(templateName()).toHaveValue('直しかけの卓');

      await user.click(button('このテンプレートを削除'));
      await user.click(await screen.findByRole('button', { name: '削除する' }));
      await waitFor(() =>
        expect(
          screen.getByRole('heading', { name: 'チャンネル構成' }),
        ).toHaveFocus(),
      );
      expect(deleteChannelTemplateAction).toHaveBeenCalledWith(
        cocTemplate.templateId,
      );
      expect(page.visited).toEqual([PATH]);
      expect(
        screen.queryByRole('link', { name: /いつもの CoC 卓/ }),
      ).toBeNull();
      expect(link(/マダミス 6人用/)).toBeInTheDocument();
    },
  );

  it(
    '削除に失敗すると、理由が出て一覧に残り、もう一度削除できる',
    {
      meta: {
        criteria: [
          'profile.channel-templates.error.delete-failed',
          'profile.channel-templates.error.no-answer#delete',
        ],
        commonEvidence: ['channel-templates-delete-failure'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      const openDialog = async () => {
        await user.click(button('このテンプレートを削除'));
        return screen.findByRole('button', { name: '削除する' });
      };
      const confirm = await openDialog();

      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof deleteChannelTemplateAction>>
        >();
      vi.mocked(deleteChannelTemplateAction).mockReturnValueOnce(promise);
      await user.click(confirm);
      // 応答を待つ間に押しても、もう一度送らない
      await user.click(confirm);
      expect(deleteChannelTemplateAction).toHaveBeenCalledTimes(1);
      await act(async () =>
        resolve(
          err({
            message: 'テンプレートを削除できませんでした',
          }),
        ),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'テンプレートを削除できませんでした',
      );
      expect(
        screen.getByRole('link', { name: /いつもの CoC 卓/, hidden: true }),
      ).toBeInTheDocument();

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(deleteChannelTemplateAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await user.click(confirm);
        expect(
          await screen.findByText(
            `テンプレートを削除できませんでした。理由 ${reason}`,
          ),
        ).toBeInTheDocument();
      }

      // 送り直しても返事が無ければ、消えたかどうかを言い切らない
      neverReach(deleteChannelTemplateAction);
      await user.click(confirm);
      expect(
        await screen.findByText(
          'サーバーに接続できず、テンプレートを削除できたか確認できませんでした',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();
      await idle(confirm);

      // ログインが切れていたら、ログインの案内に替える
      vi.mocked(deleteChannelTemplateAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await user.click(confirm);
      const guide = await screen.findByRole('dialog', { name: /ログイン/ });
      expect(guide).toHaveTextContent('テンプレートを削除できませんでした');
      cleanup();

      const again = await open(templateUrl(cocTemplate));
      await again.user.click(button('このテンプレートを削除'));
      await again.user.click(
        await screen.findByRole('button', { name: '削除する' }),
      );
      await waitFor(() => expect(stored).toEqual([mysteryTemplate]));
    },
  );
});

describe('共有', () => {
  const SHARE_ID = 'K7M2QX9R4TBN';
  const sharing = () =>
    screen.findByRole('switch', { name: 'リンクか ID を知っている人に共有' });
  const stopConfirm = () =>
    screen.findByRole('alertdialog', {
      name: '渡したリンクと ID を無効にしますか？',
    });

  it(
    '共有をオンにすると、リンクと ID が出て、それぞれをコピーできる',
    {
      meta: {
        criteria: ['profile.channel-templates-share.publish.link-and-id'],
      },
    },
    async () => {
      vi.mocked(setTemplateSharedAction).mockImplementation(
        async (_templateId, isShared) =>
          ok({ shareId: isShared ? SHARE_ID : null }),
      );
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(button('共有'));
      expect(await sharing()).not.toBeChecked();
      expect(screen.queryByRole('textbox', { name: 'リンク' })).toBeNull();

      await user.click(await sharing());
      expect(setTemplateSharedAction).toHaveBeenCalledWith(
        cocTemplate.templateId,
        true,
      );
      const url = `${location.origin}/settings/channel-templates?share=K7M2-QX9R-4TBN`;
      expect(
        await screen.findByRole('textbox', { name: 'リンク' }),
      ).toHaveValue(url);
      expect(screen.getByRole('textbox', { name: 'ID' })).toHaveValue(
        'K7M2-QX9R-4TBN',
      );

      await user.click(button('リンクをコピー'));
      expect(await screen.findByText('リンクをコピーしました')).toHaveRole(
        'status',
      );
      expect(await navigator.clipboard.readText()).toBe(url);
      await user.click(button('IDをコピー'));
      expect(await screen.findByText('IDをコピーしました')).toBeInTheDocument();
      // 成功の印は、いまクリップボードに入っている方だけに残す
      expect(screen.queryByText('リンクをコピーしました')).toBeNull();
      expect(await navigator.clipboard.readText()).toBe('K7M2-QX9R-4TBN');
    },
  );

  it(
    '共有をオフにすると確認が出て、取りやめると共有は続き、確定すると止まる',
    {
      meta: {
        criteria: ['profile.channel-templates-share.publish.stop-confirm'],
      },
    },
    async () => {
      vi.mocked(setTemplateSharedAction).mockReset();
      vi.mocked(setTemplateSharedAction).mockResolvedValue(
        ok({ shareId: null }),
      );
      stored = [{ ...cocTemplate, shareId: SHARE_ID }];
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(button('共有'));
      const toggle = await sharing();

      for (const cancel of [
        () => user.click(button('キャンセル')),
        () => user.keyboard('{Escape}'),
      ]) {
        await user.click(toggle);
        const confirm = await stopConfirm();
        expect(confirm).toHaveTextContent('K7M2-QX9R-4TBN');
        expect(toggle).toBeChecked();
        await cancel();
        await waitFor(() => expect(confirm).not.toBeInTheDocument());
        expect(toggle).toBeChecked();
        await waitFor(() => expect(toggle).toHaveFocus());
      }
      expect(setTemplateSharedAction).not.toHaveBeenCalled();

      await user.click(toggle);
      await stopConfirm();
      await user.click(button('無効にする'));
      await waitFor(() => expect(toggle).not.toBeChecked());
      expect(setTemplateSharedAction).toHaveBeenCalledExactlyOnceWith(
        cocTemplate.templateId,
        false,
      );
      expect(screen.queryByRole('textbox', { name: 'リンク' })).toBeNull();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await waitFor(() => expect(toggle).toHaveFocus());
    },
  );

  it(
    '保存していない変更があるときだけ、リンクと ID に含まれないことが出る',
    {
      meta: {
        criteria: ['profile.channel-templates-share.publish.unsaved-notice'],
      },
    },
    async () => {
      const NOTICE = '未保存の変更は含まれません';
      stored = [{ ...cocTemplate, shareId: SHARE_ID }];
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(button('共有'));
      await sharing();
      expect(screen.queryByText(NOTICE)).toBeNull();
      await user.click(button('閉じる'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      await user.type(templateName(), '改');
      await user.click(button('共有'));
      await sharing();
      expect(screen.getByText(NOTICE)).toBeVisible();
    },
  );

  it(
    '共有しているテンプレートだけ、一覧と編集の画面に「共有中」の札が出る',
    {
      meta: { criteria: ['profile.channel-templates-share.publish.badge'] },
    },
    async () => {
      stored = [{ ...cocTemplate, shareId: SHARE_ID }, mysteryTemplate];
      const { move } = await open(templateUrl(cocTemplate));
      const form = () =>
        within(screen.getByRole('form', { name: 'テンプレートを編集' }));
      expect(
        ownList().getByRole('link', { name: /いつもの CoC 卓/ }),
      ).toHaveTextContent('共有中');
      expect(
        ownList().getByRole('link', { name: /マダミス 6人用/ }),
      ).not.toHaveTextContent('共有中');
      expect(form().getByText('共有中')).toBeVisible();

      await move(templateUrl(mysteryTemplate));
      await waitFor(() =>
        expect(templateName()).toHaveValue(mysteryTemplate.name),
      );
      expect(form().queryByText('共有中')).toBeNull();

      // 別の画面で共有を始めたあとに取り直すと、開いたままの画面にも反映する
      stored = [cocTemplate, { ...mysteryTemplate, shareId: SHARE_ID }];
      await move(templateUrl(mysteryTemplate));
      expect(form().getByText('共有中')).toBeVisible();
    },
  );

  it(
    '共有の開始に失敗すると、スイッチはオフに戻り、理由が出る',
    {
      meta: {
        criteria: [
          'profile.channel-templates-share.error.publish-failed',
          'profile.channel-templates-share.error.no-answer#publish',
        ],
        commonEvidence: ['channel-templates-share-screen-failure'],
      },
    },
    async () => {
      const SUMMARY = 'テンプレートを共有できませんでした';
      vi.mocked(setTemplateSharedAction).mockReset();
      stored = [{ ...cocTemplate, shareId: null }];
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(button('共有'));
      const toggle = await sharing();
      const submit = () => user.click(toggle);

      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof setTemplateSharedAction>>
        >();
      vi.mocked(setTemplateSharedAction).mockReturnValueOnce(promise);
      await submit();
      // 応答を待つ間に押しても、もう一度送らない
      fireEvent.click(toggle);
      expect(setTemplateSharedAction).toHaveBeenCalledTimes(1);
      // 待つ間は閉じられず、失敗を見逃さない
      await user.keyboard('{Escape}');
      expect(toggle).toBeChecked();

      await act(async () => resolve(err({ message: SUMMARY })));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(SUMMARY);
      await waitFor(() => expect(toggle).not.toBeChecked());

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(setTemplateSharedAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await submit();
        expect(
          await screen.findByText(`${SUMMARY}。理由 ${reason}`),
        ).toBeInTheDocument();
        await waitFor(() => expect(toggle).not.toBeChecked());
      }

      neverReach(setTemplateSharedAction);
      await submit();
      expect(
        await screen.findByText(
          'サーバーに接続できず、テンプレートを共有できたか確認できませんでした',
        ),
      ).toBeInTheDocument();
      await waitFor(() => expect(toggle).not.toBeChecked());

      vi.mocked(setTemplateSharedAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await submit();
      expect(
        await screen.findByRole('dialog', { name: /ログイン/ }),
      ).toHaveTextContent(SUMMARY);
    },
  );

  it(
    '共有の停止に失敗すると、確認は開いたままで共有は続き、理由が出る',
    {
      meta: {
        criteria: [
          'profile.channel-templates-share.error.publish-failed',
          'profile.channel-templates-share.error.no-answer#stop',
        ],
        commonEvidence: ['channel-templates-share-stop-failure'],
      },
    },
    async () => {
      const SUMMARY = '共有を止められませんでした';
      vi.mocked(setTemplateSharedAction).mockReset();
      stored = [{ ...cocTemplate, shareId: SHARE_ID }];
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(button('共有'));
      const toggle = await sharing();
      await user.click(toggle);
      const confirm = await stopConfirm();
      // 確認の中からそのまま試し直せる
      const submit = () => user.click(button('無効にする'));

      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof setTemplateSharedAction>>
        >();
      vi.mocked(setTemplateSharedAction).mockReturnValueOnce(promise);
      await submit();
      // 応答を待つ間に押しても、もう一度送らない
      fireEvent.click(button(/無効にする|読み込み|Loading/));
      expect(setTemplateSharedAction).toHaveBeenCalledTimes(1);
      // 待つ間は閉じられず、失敗を見逃さない
      await user.keyboard('{Escape}');
      expect(confirm).toBeVisible();
      expect(toggle).toBeChecked();

      await act(async () => resolve(err({ message: SUMMARY })));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(SUMMARY);
      expect(confirm).toContainElement(alert);
      await waitFor(() => expect(toggle).toBeChecked());

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(setTemplateSharedAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await submit();
        expect(
          await screen.findByText(`${SUMMARY}。理由 ${reason}`),
        ).toBeInTheDocument();
        await waitFor(() => expect(toggle).toBeChecked());
      }

      neverReach(setTemplateSharedAction);
      await submit();
      expect(
        await screen.findByText(
          'サーバーに接続できず、共有を止められたか確認できませんでした',
        ),
      ).toBeInTheDocument();
      await waitFor(() => expect(toggle).toBeChecked());

      vi.mocked(setTemplateSharedAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await submit();
      expect(
        await screen.findByRole('dialog', { name: /ログイン/ }),
      ).toHaveTextContent(SUMMARY);
      await waitFor(() => expect(confirm).not.toBeInTheDocument());
    },
  );
});

describe('入力の検証と保存の失敗', () => {
  const expectBlocked = async (
    user: ReturnType<typeof userEvent.setup>,
    message: string,
  ) => {
    expect(status()).toHaveTextContent(message);
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    await user.click(save());
    expect(saveChannelTemplateAction).not.toHaveBeenCalled();
  };

  it(
    '規則に合わない内容は欄の下と状態に理由が出て、別のチャンネルの誤りは並びにも印が付き、保存できない',
    {
      meta: {
        criteria: ['profile.channel-templates.input.error-display'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      const FIX = '入力内容を直すと保存できます';

      await user.clear(templateName());
      expect(templateName()).toBeInvalid();
      expect(templateName()).toHaveAccessibleDescription(
        'テンプレートの名前を入力してください',
      );
      await expectBlocked(user, FIX);
      fireEvent.change(templateName(), { target: { value: 'あ'.repeat(51) } });
      expect(templateName()).toHaveAccessibleDescription(
        'テンプレートの名前は50文字までです',
      );
      await setText(user, templateName(), '卓');

      await user.click(selectRow('一般'));
      const channelName = () => screen.getByRole('textbox', { name: /^名前/ });
      await user.clear(channelName());
      expect(channelName()).toBeInvalid();
      expect(channelName()).toHaveAccessibleDescription(
        /^チャンネルの名前を入力してください/,
      );
      await expectBlocked(user, FIX);
      await user.click(selectRow('全体会議'));
      expect(rows()[0]).toHaveTextContent('名前なしPL全員 編集要修正');
      expect(rows()[1]).not.toHaveTextContent('要修正');
      await expectBlocked(user, FIX);

      await user.click(selectRow('名前なし'));
      await user.type(channelName(), '一般');
      await user.click(settings('一般').getByText('特定のPC'));
      expect(
        settings('一般').getByText('対象のPCを1つ以上選んでください'),
      ).toBeInTheDocument();
      expect(rows()[0]).toHaveTextContent('PC未選択 編集要修正');
      await expectBlocked(user, FIX);
    },
  );

  it(
    'テキストチャンネルが無い・作られるチャンネルが多すぎる内容は、理由が出て保存できない',
    {
      meta: {
        criteria: ['profile.channel-templates.input.error-display'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await user.click(selectRow('一般'));
      await user.click(settings('一般').getByText('ボイス'));
      await expectBlocked(
        user,
        'テキストチャンネルを1つ以上入れると保存できます',
      );
      await user.click(selectRow('一般'));
      await user.click(settings('一般').getByText('テキスト'));

      for (const _ of [1, 2, 3]) {
        await user.click(button('テキストチャンネルを足す'));
        await user.click(
          screen.getByRole('switch', { name: 'PLの数だけ作る' }),
        );
      }
      await expectBlocked(
        user,
        '作られるチャンネルが多すぎます。減らすと保存できます',
      );
      expect(screen.getByText(/26 \/ 25/)).toBeInTheDocument();
    },
  );

  it(
    '保存に失敗すると、編集の内容を保ったまま失敗したことが出て、もう一度保存できる',
    {
      meta: {
        criteria: [
          'profile.channel-templates.error.save-failed',
          'profile.channel-templates.error.no-answer#save',
          'profile.channel-templates.a11y.status-announced',
        ],
        commonEvidence: ['channel-templates-save-failure'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(mysteryTemplate));
      await setText(user, templateName(), '新しい卓');
      const expectFailure = async (message: string) => {
        await user.click(save());
        await waitFor(() => expect(status()).toHaveTextContent(message));
        expect(templateName()).toHaveValue('新しい卓');
        await idle(save());
      };
      const FAILED = 'テンプレートを保存できませんでした';
      vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
        err({ message: FAILED }),
      );
      await expectFailure(FAILED);

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await expectFailure(
          `テンプレートを保存できませんでした。理由 ${reason}`,
        );
      }

      neverReach(saveChannelTemplateAction);
      await expectFailure(
        'サーバーに接続できず、テンプレートを保存できたか確認できませんでした',
      );
      expect(status()).not.toHaveTextContent('Failed to fetch');

      vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      await user.click(save());
      const guide = await screen.findByRole('dialog', { name: /ログイン/ });
      expect(guide).toHaveTextContent('テンプレートを保存できませんでした');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(templateName()).toHaveValue('新しい卓');

      await waitFor(() =>
        expect(save()).toHaveAttribute('aria-disabled', 'false'),
      );
      await user.click(save());
      expect(await screen.findByText(SAVED)).toBe(status());
    },
  );

  it(
    '別の画面で変更されていたら、内容を保ったまま知らせ、「最新の内容を読み込む」で置き換えて保存し直せる',
    { meta: { criteria: ['profile.channel-templates.error.save-conflict'] } },
    async () => {
      const page = await open(templateUrl(cocTemplate));
      const { user } = page;
      const CONFLICT =
        '別の画面で変更されたため、保存できません。読み込むと、ここでの変更は失われます。';
      const latest = {
        ...cocTemplate,
        name: 'スマホで直した卓',
        channels: cocTemplate.channels.slice(0, 2),
        updatedAt: '2026-12-28T01:00:00+00:00',
      };
      await user.click(selectRow('密談場所1'));
      await setText(user, templateName(), 'PC で直した卓');
      vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
        err({ message: CONFLICT, latest }),
      );
      await user.click(save());
      await waitFor(() => expect(status()).toHaveTextContent(CONFLICT));
      expect(templateName()).toHaveValue('PC で直した卓');

      stored = [latest, mysteryTemplate];
      await user.click(button('最新の内容を読み込む'));
      expect(templateName()).toHaveValue('スマホで直した卓');
      expect(
        screen.getByRole('heading', { name: 'テンプレートを編集' }),
      ).toHaveFocus();
      expect(rowNames()).toEqual(['一般', '共通情報']);
      expect(selectedRow()).toBe('共通情報');
      expect(status()).toBeEmptyDOMElement();
      await waitFor(() => expect(link(/スマホで直した卓/)).toBeInTheDocument());
      await setText(user, templateName(), 'もう一度');
      await user.click(save());
      expect(await screen.findByText(SAVED)).toBe(status());
      expect(
        vi.mocked(saveChannelTemplateAction).mock.calls.at(-1)?.[0].updatedAt,
      ).toBe(latest.updatedAt);

      // 消されていたときは、読み込むと見つからない表示に変わる
      await setText(user, templateName(), 'さらに');
      vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
        err({ message: CONFLICT, latest: null }),
      );
      await user.click(save());
      await waitFor(() => expect(status()).toHaveTextContent(CONFLICT));
      expect(templateName()).toHaveValue('さらに');
      stored = [mysteryTemplate];
      await user.click(button('最新の内容を読み込む'));
      expect(
        await screen.findByText('テンプレートが見つかりません'),
      ).toBeInTheDocument();
    },
  );
});

describe('ログインし直したとき', () => {
  it('戻した入力は、元にした版のまま保存を試みる', async () => {
    const { user } = await open(templateUrl(cocTemplate));
    await setText(user, templateName(), '直しかけの卓');
    vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    await user.click(save());
    await screen.findByRole('dialog', { name: /ログイン/ });
    cleanup();

    // ログインし直すまでの間に、別の画面で変わっていた
    stored = [{ ...cocTemplate, updatedAt: SAVED_AT }, mysteryTemplate];
    const again = await open(templateUrl(cocTemplate));
    await waitFor(() => expect(templateName()).toHaveValue('直しかけの卓'));
    await again.user.click(save());
    expect(
      vi.mocked(saveChannelTemplateAction).mock.calls.at(-1)?.[0].updatedAt,
    ).toBe(cocTemplate.updatedAt);
  });
});

describe('広い幅での編集', () => {
  const panel = () => screen.queryByRole('dialog', { name: /」の設定$/ });
  const editingRows = () =>
    rows()
      .filter((row) => row.hasAttribute('data-editing'))
      .map((row) => row.querySelector('[data-user-value]')?.textContent);

  it(
    '設定を開いたまま別のチャンネルに切り替えられ、並びのその行に印が付く',
    {
      meta: {
        criteria: ['profile.channel-templates.edit.settings-switch'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      expect(panel()).toBeNull();
      expect(editingRows()).toEqual([]);

      await user.click(selectRow('共通情報'));
      expect(panel()).toHaveAccessibleName('「共通情報」の設定');
      expect(editingRows()).toEqual(['共通情報']);
      await user.click(selectRow('観戦'));
      expect(panel()).toHaveAccessibleName('「観戦」の設定');
      expect(editingRows()).toEqual(['観戦']);

      // 開いたまま足すと、足したチャンネルの設定に替わる
      await user.click(button('テキストチャンネルを足す'));
      expect(panel()).toHaveAccessibleName('「新しいチャンネル」の設定');
      await user.click(selectRow('観戦'));
    },
  );

  const expectClosed = async () => {
    await waitFor(() => expect(panel()).toBeNull());
    expect(editingRows()).toEqual([]);
  };

  it(
    '閉じるボタンか Escape で閉じると行にフォーカスが戻り、見本を押しても閉じる',
    {
      meta: {
        criteria: ['profile.channel-templates.edit.settings-close'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      const close = () =>
        within(screen.getByRole('dialog')).getByRole('button', {
          name: '閉じる',
        });

      await user.click(selectRow('共通情報'));
      await user.click(selectRow('観戦'));
      await user.click(close());
      await expectClosed();
      await waitFor(() => expect(selectRow('観戦')).toHaveFocus());

      await user.keyboard('{Enter}');
      await waitFor(() => expect(close()).toHaveFocus());
      await user.keyboard('{Escape}');
      await expectClosed();
      await waitFor(() => expect(selectRow('観戦')).toHaveFocus());

      await user.keyboard('{Enter}');
      await waitFor(() => expect(close()).toHaveFocus());
      await user.click(playerCount());
      await expectClosed();
      expect(playerCount()).toHaveFocus();
    },
  );

  it(
    '変えた内容は閉じても残って未保存と分かり、保存の段を押しても閉じる',
    {
      meta: {
        criteria: ['profile.channel-templates.edit.settings-close'],
      },
    },
    async () => {
      const { user } = await open(templateUrl(cocTemplate));
      await user.click(selectRow('観戦'));
      await user.type(screen.getByRole('textbox', { name: /^名前/ }), '席');
      await user.keyboard('{Escape}');
      await expectClosed();
      expect(rowNames()).toContain('観戦席');
      expect(status()).toHaveTextContent(DIRTY);
      await user.click(selectRow('観戦席'));
      await user.click(save());
      await expectClosed();
      expect(saveChannelTemplateAction).toHaveBeenCalledTimes(1);
    },
  );
});

describe('狭い幅での編集', () => {
  it('チャンネルを押すか足すと、その設定がシートで開く', async () => {
    layout.isWide = false;
    const { user } = await open(templateUrl(mysteryTemplate));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(selectRow('全体会議'));
    const sheet = await screen.findByRole('dialog', {
      name: '「全体会議」の設定',
    });
    await user.click(within(sheet).getByRole('button', { name: '上へ' }));
    // シートの後ろは読み上げの対象から外れるので、知らせをシートの中に出す
    expect(
      within(sheet)
        .getAllByRole('status')
        .map((element) => element.textContent),
    ).toEqual(['「全体会議」を2個中1番目に動かしました', DIRTY]);
    await user.click(within(sheet).getByRole('button', { name: '閉じる' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(rowNames()).toEqual(['全体会議', '一般']);

    await user.click(button('テキストチャンネルを足す'));
    expect(
      await screen.findByRole('dialog', { name: '「新しいチャンネル」の設定' }),
    ).toBeInTheDocument();
  });
});

describe('共有されたテンプレートの取り込み', () => {
  const ID = 'K7M2-QX9R-4TBN';
  const SHARE_URL = `${PATH}?share=${ID}`;
  const NOT_FOUND = 'テンプレートが見つかりません。ID を確かめてください。';
  const dialog = async () =>
    within(
      await screen.findByRole('dialog', { name: 'テンプレートを取り込む' }),
    );
  const field = () => screen.getByRole('textbox', { name: 'リンクか ID' });
  const expectContent = async () => {
    const shown = await dialog();
    expect(
      await shown.findByRole('heading', { name: 'いつもの CoC 卓' }),
    ).toBeVisible();
    expect(shown.getByText('ミナのテンプレート')).toBeVisible();
    const channels = within(
      shown.getByRole('list', { name: 'チャンネル' }),
    ).getAllByRole('listitem');
    expect(channels).toHaveLength(sharedTemplate.channels.length);
    sharedTemplate.channels.forEach(({ name }, index) => {
      expect(channels[index]).toHaveTextContent(name);
    });
  };

  beforeEach(() => {
    vi.mocked(getSharedChannelTemplate).mockReset();
    vi.mocked(previewSharedTemplateAction).mockReset();
    vi.mocked(importSharedTemplateAction).mockReset();
    vi.mocked(getSharedChannelTemplate).mockResolvedValue(ok(sharedTemplate));
    vi.mocked(previewSharedTemplateAction).mockResolvedValue(
      ok(sharedTemplate),
    );
  });

  it(
    '未ログインで共有リンクを開くとログインの案内が出て、ログインすると内容が出る',
    {
      meta: {
        criteria: [
          'profile.channel-templates-share.access.guest-login-required',
        ],
      },
    },
    async () => {
      vi.mocked(getCurrentUserId).mockResolvedValueOnce(
        err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
      );
      const { move } = await open(SHARE_URL);
      expect(
        screen.getByText('共有されたテンプレートを見るにはログインが必要です'),
      ).toBeVisible();
      expect(getSharedChannelTemplate).not.toHaveBeenCalled();

      await move(SHARE_URL);
      await expectContent();
    },
  );

  it(
    '共有リンクを開くか、ID かリンクを入れると、名前・作った人・チャンネルが出る',
    { meta: { criteria: ['profile.channel-templates-share.import.preview'] } },
    async () => {
      const { user } = await open(SHARE_URL);
      await expectContent();
      expect(getSharedChannelTemplate).toHaveBeenCalledWith('K7M2QX9R4TBN');
      await user.click(button('キャンセル'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      for (const input of [ID, `https://example.com${SHARE_URL}`]) {
        await user.click(button('リンク・ID から取り込む'));
        await dialog();
        expect(field()).toHaveValue('');
        await user.type(field(), input);
        await user.click(button('内容を見る'));
        await expectContent();
        expect(previewSharedTemplateAction).toHaveBeenLastCalledWith(input);
        await user.click(button('キャンセル'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      }
    },
  );

  it(
    '「自分のテンプレートに追加」を押すと保存され、その編集の画面が開く',
    { meta: { criteria: ['profile.channel-templates-share.import.add'] } },
    async () => {
      vi.mocked(importSharedTemplateAction).mockImplementation(
        async (_input, templateId) => {
          stored = [
            {
              ...mysteryTemplate,
              templateId,
              name: sharedTemplate.name,
              channels: sharedTemplate.channels,
              shareId: null,
            },
          ];
          return ok(undefined);
        },
      );
      stored = [];
      const { user, visited } = await open(SHARE_URL);
      await user.click(
        await screen.findByRole('button', { name: '自分のテンプレートに追加' }),
      );

      await waitFor(() => expect(visited).toHaveLength(1));
      expect(importSharedTemplateAction).toHaveBeenCalledTimes(1);
      expect(visited[0]).toBe(`${PATH}?template=${stored[0]?.templateId}`);
      expect(vi.mocked(importSharedTemplateAction).mock.lastCall?.[0]).toBe(ID);
      // 戻ったときに取り込む画面がもう一度開かないよう、共有リンクは履歴に残さない
      expect(router.push).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(templateName()).toHaveValue('いつもの CoC 卓');
      expect(rows()).toHaveLength(sharedTemplate.channels.length);
      await waitFor(() =>
        expect(
          screen.getByRole('heading', { name: 'テンプレートを編集' }),
        ).toHaveFocus(),
      );
    },
  );

  it(
    '見つからない ID は、どれも同じ文が出て、入力は残る',
    { meta: { criteria: ['profile.channel-templates-share.error.not-found'] } },
    async () => {
      vi.mocked(previewSharedTemplateAction).mockResolvedValue(
        err({ message: NOT_FOUND, isNotFound: true }),
      );
      const { user } = await open();
      await user.click(button('リンク・ID から取り込む'));
      await dialog();
      // 共有を止めた ID は、サーバーが見つからないと答える。形の違う文字は送らない
      for (const input of ['ID ではない文字', 'K7M2-QX9R-4TBX']) {
        await user.clear(field());
        expect(screen.queryByText(NOT_FOUND)).toBeNull();
        await user.type(field(), input);
        await user.click(button('内容を見る'));
        expect(await screen.findByText(NOT_FOUND)).toBeVisible();
        expect(field()).toHaveValue(input);
        expect(field()).toHaveAccessibleDescription(NOT_FOUND);
      }
      // 正しい形に直すと、前の失敗は消える
      await user.clear(field());
      await user.type(field(), ID);
      expect(screen.queryByText(NOT_FOUND)).toBeNull();
      expect(previewSharedTemplateAction).toHaveBeenCalledTimes(1);

      cleanup();
      vi.mocked(getSharedChannelTemplate).mockResolvedValue(ok(null));
      await open(SHARE_URL);
      expect(await screen.findByText(NOT_FOUND)).toBeVisible();
      expect(field()).toHaveValue(ID);
    },
  );

  it(
    '20件あると、追加のボタンの代わりに、上限に達した件数が出る',
    {
      meta: {
        criteria: ['profile.channel-templates-share.error.limit-reached'],
      },
    },
    async () => {
      const LIMIT = '自分のテンプレート 20 / 20件';
      const fill = (count: number) =>
        Array.from({ length: count }, (_, index) => ({
          ...cocTemplate,
          templateId: `01KDHTEMPLATE${String(index).padStart(13, '0')}`,
        }));
      stored = fill(20);
      await open(SHARE_URL);
      await expectContent();
      const shown = await dialog();
      expect(shown.getByText(LIMIT)).toBeVisible();
      expect(
        shown.queryByRole('button', { name: '自分のテンプレートに追加' }),
      ).toBeNull();

      cleanup();
      stored = fill(19);
      await open(SHARE_URL);
      await expectContent();
      expect(button('自分のテンプレートに追加')).toBeEnabled();
      expect(screen.queryByText(LIMIT)).toBeNull();
    },
  );

  it(
    '追加に失敗すると、内容を保ったまま失敗が出て、もう一度追加できる',
    {
      meta: {
        criteria: [
          'profile.channel-templates-share.error.import-failed',
          'profile.channel-templates-share.error.no-answer#import',
        ],
        commonEvidence: ['channel-templates-import-screen-failure'],
      },
    },
    async () => {
      const { user, visited } = await open(SHARE_URL);
      const add = () => user.click(button('自分のテンプレートに追加'));
      const expectFailure = async (message: string) => {
        await waitFor(() =>
          expect(screen.getByRole('alert')).toHaveTextContent(message),
        );
        await expectContent();
        await waitFor(() =>
          expect(button('自分のテンプレートに追加')).toBeEnabled(),
        );
      };
      await expectContent();

      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof importSharedTemplateAction>>
        >();
      vi.mocked(importSharedTemplateAction).mockReturnValueOnce(promise);
      await add();
      // 待つ間は、もう一度送ることも閉じることもできない
      fireEvent.click(screen.getByRole('button', { name: /追加中/ }));
      await user.keyboard('{Escape}');
      expect(importSharedTemplateAction).toHaveBeenCalledTimes(1);
      await act(async () => resolve(err({ message: '追加できませんでした' })));
      await expectFailure('追加できませんでした');

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(importSharedTemplateAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await add();
        await expectFailure(
          `テンプレートを追加できませんでした。理由 ${reason}`,
        );
      }

      neverReach(importSharedTemplateAction);
      await add();
      await expectFailure(
        'サーバーに接続できず、テンプレートを追加できたか確認できませんでした',
      );
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();
      expect(visited).toEqual([]);

      vi.mocked(importSharedTemplateAction).mockResolvedValueOnce(
        ok(undefined),
      );
      await add();
      await waitFor(() => expect(visited).toHaveLength(1));
      // 送り直しても2つにならないよう、どれも同じ ID で送る
      const ids = vi
        .mocked(importSharedTemplateAction)
        .mock.calls.map(([, templateId]) => templateId);
      expect(ids).toHaveLength(4 + ATTEMPTS);
      expect(new Set(ids).size).toBe(1);
    },
  );

  it(
    '内容を読み込めないと、入力を残したまま理由が出て、もう一度送れる',
    {
      meta: {
        criteria: ['profile.channel-templates-share.error.read-failed'],
        commonEvidence: ['channel-templates-preview-screen-failure'],
      },
    },
    async () => {
      const { user } = await open();
      await user.click(button('リンク・ID から取り込む'));
      await dialog();
      await user.type(field(), ID);
      const send = () => user.click(button('内容を見る'));
      const expectFailure = async (message: string) => {
        await waitFor(() =>
          expect(screen.getByRole('alert')).toHaveTextContent(message),
        );
        expect(field()).toHaveValue(ID);
        expect(field()).toBeValid();
        expect(field()).not.toHaveAccessibleDescription();
        await waitFor(() => expect(button('内容を見る')).toBeEnabled());
      };

      const { promise, resolve } =
        Promise.withResolvers<
          Awaited<ReturnType<typeof previewSharedTemplateAction>>
        >();
      vi.mocked(previewSharedTemplateAction).mockReturnValueOnce(promise);
      await send();
      fireEvent.click(screen.getByRole('button', { name: /読み込み中/ }));
      await user.type(field(), '{Enter}');
      expect(previewSharedTemplateAction).toHaveBeenCalledTimes(1);
      await act(async () => resolve(err({ message: '読み込めませんでした' })));
      await expectFailure('読み込めませんでした');

      for (const reason of ['unregistered', 'unavailable'] as const) {
        vi.mocked(previewSharedTemplateAction).mockResolvedValueOnce(
          err({ reason, message: `理由 ${reason}` }),
        );
        await send();
        await expectFailure(
          `テンプレートを読み込めませんでした。理由 ${reason}`,
        );
      }

      vi.mocked(previewSharedTemplateAction).mockRejectedValueOnce(
        new Error('Failed to fetch'),
      );
      await send();
      await expectFailure('テンプレートを読み込めませんでした');
      expect(screen.queryByText(/Failed to fetch/)).toBeNull();

      await send();
      await expectContent();
    },
  );

  it(
    '共有リンクの内容だけを読み込めなくても、自分の一覧は出る',
    { meta: { commonEvidence: ['channel-templates-share-link-failure'] } },
    async () => {
      vi.mocked(getSharedChannelTemplate).mockResolvedValue(
        err(new Error('internal')),
      );
      await open(SHARE_URL);
      expect(
        (await dialog()).getByText('テンプレートを読み込めませんでした'),
      ).toBeVisible();
      expect(field()).toHaveValue(ID);
      expect(screen.queryByText(/internal/)).toBeNull();
      expect(screen.getByText(cocTemplate.name)).toBeInTheDocument();
    },
  );

  it('ログインが切れていると、入力を閉じてログインの案内を出す', async () => {
    vi.mocked(previewSharedTemplateAction).mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    const { user } = await open();
    await user.click(button('リンク・ID から取り込む'));
    await dialog();
    await user.click(button('内容を見る'));
    expect(
      await screen.findByText('リンクか ID を入力してください'),
    ).toBeVisible();
    await user.type(field(), ID);
    await user.click(button('内容を見る'));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'テンプレートを取り込む' }),
      ).toBeNull(),
    );
    expect(
      await screen.findByText(/テンプレートを読み込めませんでした/),
    ).toBeVisible();
  });

  it('追加のときにログインが切れていても、ログインのあとに続きから始められる', async () => {
    vi.mocked(importSharedTemplateAction).mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    window.history.replaceState(null, '', SHARE_URL);
    const { user } = await open(SHARE_URL);
    await expectContent();
    await user.click(button('自分のテンプレートに追加'));
    await user.click(await screen.findByRole('button', { name: '閉じる' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // ログインすると今の URL に戻るので、共有の指定を残す
    expect(`${location.pathname}${location.search}`).toBe(SHARE_URL);
    await user.click(button('リンク・ID から取り込む'));
    await expectContent();
    await user.click(button('キャンセル'));
    expect(location.search).toBe('');
  });
});

describe('返事が届かないとき', () => {
  /** サーバーでの処理は済ませ、1回目の応答だけを落とす */
  const loseFirst = <Args extends unknown[], Answer>(
    action: (...args: Args) => Promise<Answer>,
    run?: (...args: Args) => Promise<Answer>,
  ) => {
    vi.mocked(action).mockClear();
    if (run) vi.mocked(action).mockImplementation(run);
    loseAnswers(action, 1);
  };
  const expectNoFailure = () =>
    expect(screen.queryByText(/できませんでした/)).toBeNull();

  it(
    'テンプレートの保存と削除は、裏で送り直して、いつもの成功の表示になる',
    {
      meta: {
        commonEvidence: ['channel-templates-resend-own'],
        criteria: [
          'profile.channel-templates.error.answer-lost#save',
          'profile.channel-templates.error.answer-lost#delete',
        ],
      },
    },
    async () => {
      const saving = await open(templateUrl(mysteryTemplate));
      await setText(saving.user, templateName(), '新しい卓');
      loseFirst(saveChannelTemplateAction);
      await saving.user.click(save());
      await waitFor(() => expect(status()).toHaveTextContent(SAVED));
      expect(saveChannelTemplateAction).toHaveBeenCalledTimes(2);
      expectNoFailure();
      cleanup();

      const deleting = await open(templateUrl(cocTemplate));
      await deleting.user.click(button('このテンプレートを削除'));
      loseFirst(deleteChannelTemplateAction);
      await deleting.user.click(
        await screen.findByRole('button', { name: '削除する' }),
      );
      await waitFor(() => expect(deleting.visited).toEqual([PATH]));
      expect(deleteChannelTemplateAction).toHaveBeenCalledTimes(2);
      expectNoFailure();
    },
  );

  it(
    '共有の開始・停止と、共有されたテンプレートの追加は、裏で送り直して、いつもの成功の表示になる',
    {
      meta: {
        commonEvidence: ['channel-templates-resend-share'],
        criteria: [
          'profile.channel-templates-share.error.answer-lost#publish',
          'profile.channel-templates-share.error.answer-lost#stop',
          'profile.channel-templates-share.error.answer-lost#import',
        ],
      },
    },
    async () => {
      const setShared: typeof setTemplateSharedAction = async (_, isShared) =>
        ok({ shareId: isShared ? 'K7M2QX9R4TBN' : null });
      stored = [{ ...cocTemplate, shareId: null }];
      const sharing = await open(templateUrl(cocTemplate));
      await sharing.user.click(button('共有'));
      const toggle = await screen.findByRole('switch');
      loseFirst(setTemplateSharedAction, setShared);
      await sharing.user.click(toggle);
      expect(await screen.findByDisplayValue('K7M2-QX9R-4TBN')).toBeVisible();
      expect(setTemplateSharedAction).toHaveBeenCalledTimes(2);
      expectNoFailure();

      loseFirst(setTemplateSharedAction, setShared);
      await sharing.user.click(toggle);
      await sharing.user.click(
        await screen.findByRole('button', { name: '無効にする' }),
      );
      await waitFor(() => expect(toggle).not.toBeChecked());
      expect(screen.queryByDisplayValue('K7M2-QX9R-4TBN')).toBeNull();
      expect(setTemplateSharedAction).toHaveBeenCalledTimes(2);
      expectNoFailure();
      cleanup();

      vi.mocked(getSharedChannelTemplate).mockResolvedValue(ok(sharedTemplate));
      const importing = await open(`${PATH}?share=K7M2QX9R4TBN`);
      loseFirst(importSharedTemplateAction, async () => ok(undefined));
      await importing.user.click(
        await screen.findByRole('button', { name: '自分のテンプレートに追加' }),
      );
      await waitFor(() => expect(importing.visited).toHaveLength(1));
      const ids = vi
        .mocked(importSharedTemplateAction)
        .mock.calls.map(([, id]) => id);
      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(1);
      expectNoFailure();
    },
  );

  it('新しいテンプレートの ID がほかの行と重なったら、ID を振り直して保存と追加をやり直し、画面には出さない', async () => {
    const taken = { message: '保存できませんでした', isIdTaken: true as const };
    const saving = await open(`${PATH}?from=blank`);
    await setText(saving.user, templateName(), '新しい卓');
    vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(err(taken));
    await saving.user.click(save());
    await waitFor(() => expect(saving.visited).toHaveLength(1));
    const savedIds = vi
      .mocked(saveChannelTemplateAction)
      .mock.calls.map(([{ templateId }]) => templateId);
    expect(new Set(savedIds).size).toBe(2);
    expect(saving.visited[0]).toContain(savedIds[1]);
    expectNoFailure();
    cleanup();

    vi.mocked(getSharedChannelTemplate).mockResolvedValue(ok(sharedTemplate));
    const importing = await open(`${PATH}?share=K7M2QX9R4TBN`);
    vi.mocked(importSharedTemplateAction)
      .mockResolvedValueOnce(err(taken))
      .mockResolvedValueOnce(ok(undefined));
    await importing.user.click(
      await screen.findByRole('button', { name: '自分のテンプレートに追加' }),
    );
    await waitFor(() => expect(importing.visited).toHaveLength(1));
    const copyIds = vi
      .mocked(importSharedTemplateAction)
      .mock.calls.map(([, id]) => id);
    expect(new Set(copyIds).size).toBe(2);
    expect(importing.visited[0]).toContain(copyIds[1]);
    expectNoFailure();
  });

  it('ID を振り直したあとに返事が届かなければ、もう一度押したときも振り直した ID で送る', async () => {
    const taken = { message: '保存できませんでした', isIdTaken: true as const };
    const saving = await open(`${PATH}?from=blank`);
    await setText(saving.user, templateName(), '新しい卓');
    vi.mocked(saveChannelTemplateAction).mockResolvedValueOnce(err(taken));
    neverReach(saveChannelTemplateAction);
    await saving.user.click(save());
    await waitFor(() => expect(status()).toHaveTextContent(/確認できません/));
    await idle(save());
    await saving.user.click(save());
    await waitFor(() => expect(saving.visited).toHaveLength(1));
    const savedIds = vi
      .mocked(saveChannelTemplateAction)
      .mock.calls.map(([{ templateId }]) => templateId);
    expect(savedIds).toHaveLength(ATTEMPTS + 2);
    expect(new Set(savedIds.slice(1)).size).toBe(1);
    expect(savedIds[0]).not.toBe(savedIds[1]);
    cleanup();

    vi.mocked(getSharedChannelTemplate).mockResolvedValue(ok(sharedTemplate));
    const importing = await open(`${PATH}?share=K7M2QX9R4TBN`);
    const add = async () => {
      const target = await screen.findByRole('button', {
        name: '自分のテンプレートに追加',
      });
      await idle(target);
      await importing.user.click(target);
    };
    vi.mocked(importSharedTemplateAction).mockResolvedValueOnce(err(taken));
    neverReach(importSharedTemplateAction);
    await add();
    await screen.findByText(/確認できませんでした/);
    vi.mocked(importSharedTemplateAction).mockResolvedValueOnce(ok(undefined));
    await add();
    await waitFor(() => expect(importing.visited).toHaveLength(1));
    const copyIds = vi
      .mocked(importSharedTemplateAction)
      .mock.calls.map(([, id]) => id);
    expect(copyIds).toHaveLength(ATTEMPTS + 2);
    expect(new Set(copyIds.slice(1)).size).toBe(1);
    expect(copyIds[0]).not.toBe(copyIds[1]);
  });

  it(
    '保存できていたのに結果が分からなかったあと、直してもう一度保存すると、食い違いにせず直した内容を保存する',
    { meta: { criteria: ['profile.channel-templates.error.resend-edited'] } },
    async () => {
      // 実際と同じく、読み込んだ版と違えば断り、内容まで同じなら成功にする
      let version = 0;
      vi.mocked(saveChannelTemplateAction).mockImplementation(
        async ({ templateId, updatedAt }, values) => {
          const latest = stored.find((item) => item.templateId === templateId);
          if (latest && latest.updatedAt !== updatedAt) {
            const { name, channels } = latest;
            return equals({ name, channels }, values)
              ? ok({ updatedAt: latest.updatedAt })
              : err({ message: '別の画面で変更されました', latest });
          }
          version += 1;
          const saved = {
            ...values,
            templateId,
            updatedAt: `2027-01-01T00:00:0${version}+00:00`,
            shareId: null,
          };
          stored = [
            saved,
            ...stored.filter((item) => item.templateId !== templateId),
          ];
          return ok({ updatedAt: saved.updatedAt });
        },
      );
      for (const url of [templateUrl(mysteryTemplate), `${PATH}?from=blank`]) {
        const { user } = await open(url);
        await setText(user, templateName(), '1回目');
        loseAnswers(saveChannelTemplateAction, ATTEMPTS);
        await user.click(save());
        await waitFor(() =>
          expect(status()).toHaveTextContent(/確認できません/),
        );
        await idle(save());

        await setText(user, templateName(), '2回目');
        await user.click(save());
        await waitFor(() => expect(status()).toHaveTextContent(SAVED));
        expect(stored.map(({ name }) => name)).toContain('2回目');
        expect(stored.map(({ name }) => name)).not.toContain('1回目');
        cleanup();
      }
    },
  );
});
