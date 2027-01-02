import { act, screen, waitFor, within } from '@testing-library/react';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadSearchParams, toSearchParams } from '../searchParams';
import { scenarios } from './ScenarioListPanel/fixtures';

import {
  cardNames,
  chooseSort,
  filterPanel,
  searchBox,
  setupScenarioBrowse,
} from '@/__tests__/helpers/scenarioBrowse';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh: vi.fn() }),
}));

beforeEach(() => {
  useAuth.mockReturnValue({
    user: { userId: 'viewer' },
    isAuthenticated: true,
    isNewUser: false,
  });
});

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

/** つまみを持ったまま待つ時間。止まってから反映するまでの待ち（300ms）より長くする */
const HOLD_DURATION_MS = 500;

type Browse = ReturnType<typeof setupScenarioBrowse>;

const allNames = scenarios.map(({ name }) => name);
const [seaside] = scenarios;
/** 条件があるときだけ1件に絞られる一覧。結果が変わったことをカードで確かめる */
const selectNarrowed = (query: URLSearchParams) => {
  const hasCondition = [...query.keys()].some(
    (key) => !['limit', 'offset', 'sort'].includes(key),
  );
  return hasCondition && seaside ? [seaside] : scenarios;
};
const setupNarrowed = async (searchParams = '') => {
  const browse = setupScenarioBrowse({ searchParams, select: selectNarrowed });
  await waitFor(() => expect(cardNames()).not.toEqual([]));
  return browse;
};

const option = (name: string) =>
  filterPanel().getByRole('checkbox', { name: new RegExp(`^${name}（`) });
const category = (name: string) =>
  filterPanel().getByRole('radio', { name: new RegExp(`^${name}`) });

const search = async ({ user }: Browse, text: string) => {
  await user.clear(searchBox());
  if (text !== '') {
    await user.click(searchBox());
    await user.paste(text);
  }
  await user.keyboard('{Escape}{Enter}');
};

const raiseMinimum = async ({ user }: Browse, name: string) => {
  const [minimum] = await filterPanel().findAllByRole('slider', { name });
  minimum?.focus();
  await user.keyboard('{ArrowRight}');
};

/** 見つからない名前の扱いだけは、検索 API と同じ変換で決める一覧 */
const setupUnknownNames = async () => {
  const browse = setupScenarioBrowse({
    select: (query) =>
      toSearchParams(loadSearchParams(query)).hasUnmatched ? [] : scenarios,
  });
  await waitFor(() => expect(cardNames()).toEqual(allNames));
  return browse;
};

/** 見つからない名前の知らせ。検索中の表示も status なので、文で選ぶ */
const unknownNameStatus = async (message: string) => {
  const status = (await screen.findByText(message)).closest(
    'output, [role="status"]',
  );
  expect(status).toBeInTheDocument();
};

describe('分類の件数を取得できないとき', () => {
  const unknownCounts = {
    all: 'unavailable',
    fav: 'unavailable',
    played: 'unavailable',
    unplayed: 'unavailable',
  } as const;

  it(
    'ログイン済みなら、件数だけを出さずに一覧を表示し、分類も選べる',
    {
      meta: {
        criteria: [
          'scenarios.browse.error.category-counts-failed-keeps-list',
          'scenarios.browse.error.category-counts-failed-hides-counts',
        ],
      },
    },
    async () => {
      const { user, lastUrl } = setupScenarioBrowse({
        searchParams: '?is=fav&notIs=played',
        categoryCounts: unknownCounts,
      });
      await waitFor(() => expect(cardNames()).toEqual(allNames));
      expect(
        filterPanel()
          .getAllByRole('radio')
          .map((radio) => radio.closest('label')?.textContent),
      ).toEqual(['すべて', 'お気に入り', 'プレイ済み', '未プレイ']);
      expect(category('お気に入り')).toBeChecked();

      await user.click(category('未プレイ'));
      await waitFor(() => expect(lastUrl()?.get('is')).toBe('unplayed'));
      expect(category('未プレイ')).toBeChecked();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it('一致するシナリオが無くても、ログイン済みならログインを案内しない', async () => {
    for (const isDetailOpen of [false, true]) {
      const { unmount } = setupScenarioBrowse({
        searchParams: '?is=fav',
        select: () => [],
        categoryCounts: unknownCounts,
        isDetailOpen,
      });
      expect(
        await screen.findByRole('button', { name: '条件をリセット' }),
      ).toBeVisible();
      expect(screen.queryByRole('button', { name: 'ログイン' })).toBeNull();
      unmount();
    }
  });
});

describe('検索欄での検索', () => {
  it(
    '登録されていないタグ・システムを含めて検索すると、0件になり、見つからないことを知らせる',
    { meta: { criteria: ['scenarios.browse.keyword.unknown-name-included'] } },
    async () => {
      const browse = await setupUnknownNames();
      for (const [query, message] of [
        ['tags:未登録', 'タグ『未登録』は見つかりません'],
        ['system:不明', 'システム『不明』は見つかりません'],
      ] as const) {
        await search(browse, query);
        await unknownNameStatus(message);
        expect(
          await screen.findByText(
            '条件に一致するシナリオが見つかりませんでした',
          ),
        ).toBeVisible();
        expect(screen.getByText('検索結果：0件')).toBeInTheDocument();
        expect(cardNames()).toEqual([]);

        await search(browse, '');
        await waitFor(() => expect(cardNames()).toEqual(allNames));
        expect(screen.queryByText(message)).not.toBeInTheDocument();
      }
    },
  );

  it(
    '登録されていないタグ・システムを除いて検索すると、見つからないことを知らせ、その条件が無いときと同じ結果を出す',
    { meta: { criteria: ['scenarios.browse.keyword.unknown-name-excluded'] } },
    async () => {
      const browse = await setupUnknownNames();
      for (const [query, message] of [
        ['-tags:未登録', 'タグ『未登録』は見つかりません'],
        ['-system:不明', 'システム『不明』は見つかりません'],
      ] as const) {
        const requestCount = browse.requests().length;
        await search(browse, query);
        await unknownNameStatus(message);
        await waitFor(() =>
          expect(browse.requests().length).toBeGreaterThan(requestCount),
        );
        await waitFor(() =>
          expect(screen.queryByText('検索中')).not.toBeInTheDocument(),
        );
        expect(cardNames()).toEqual(allNames);
      }
    },
  );

  it(
    '入力している間は結果も URL も変わらず、Enter で検索する',
    { meta: { criteria: ['scenarios.browse.keyword.enter-to-search'] } },
    async () => {
      const { user, requests, onUrlUpdate, lastUrl } = await setupNarrowed();
      await user.type(searchBox(), '海辺');
      expect(requests()).toEqual(['']);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(cardNames()).toEqual(allNames);

      await user.keyboard('{Enter}');
      await waitFor(() => expect(cardNames()).toEqual([seaside?.name]));
      expect(requests()).toEqual(['', 'q=海辺']);
      await waitFor(() => expect(lastUrl()?.get('q')).toBe('海辺'));
    },
  );

  it(
    '検索すると、検索欄に書いていない左の条件は外れる',
    { meta: { criteria: ['scenarios.browse.keyword.replaces-conditions'] } },
    async () => {
      const browse = await setupNarrowed(
        '?systems=coc7&tags=horror&minPlayer=3&maxPlaytime=5&is=fav',
      );
      await search(browse, '海辺 tags:青春');

      await waitFor(() =>
        expect(browse.requests().at(-1)).toBe('tags=youth&q=海辺'),
      );
      await waitFor(() =>
        expect(option('青春')).toHaveAccessibleName('青春（含む）'),
      );
      expect(option('クトゥルフ神話TRPG')).toHaveAccessibleName(
        'クトゥルフ神話TRPG（指定なし）',
      );
      expect(option('ホラー')).toHaveAccessibleName('ホラー（指定なし）');
      expect(filterPanel().getByText('1〜10人+')).toBeVisible();
      expect(filterPanel().getByText('1〜20時間+')).toBeVisible();
      expect(category('すべて')).toBeChecked();
      await waitFor(() =>
        expect(browse.lastUrl()?.toString()).toBe(
          new URLSearchParams({ tags: 'youth', q: '海辺' }).toString(),
        ),
      );
    },
  );

  it(
    'タグ・システム・人数・時間・分類を指定して検索すると、左の絞り込みも同じ条件になる',
    { meta: { criteria: ['scenarios.browse.keyword.syncs-panel'] } },
    async () => {
      const browse = await setupNarrowed();
      await search(
        browse,
        'tags:ホラー -tags:青春 system:エモクロアTRPG players:2-4 time:3-6 is:played',
      );
      await waitFor(() =>
        expect(option('ホラー')).toHaveAccessibleName('ホラー（含む）'),
      );
      expect(option('青春')).toHaveAccessibleName('青春（除外）');
      expect(option('エモクロアTRPG')).toHaveAccessibleName(
        'エモクロアTRPG（含む）',
      );
      await waitFor(() =>
        expect(filterPanel().getByText('2〜4人')).toBeVisible(),
      );
      expect(filterPanel().getByText('3〜6時間')).toBeVisible();
      expect(category('プレイ済み')).toBeChecked();
    },
  );

  it(
    '「検索欄をクリア」は文字だけを消し、結果と URL は変えない',
    { meta: { criteria: ['scenarios.browse.keyword.clear-input'] } },
    async () => {
      const { user, requests, onUrlUpdate } = await setupNarrowed(
        '?q=海辺&tags=horror',
      );
      expect(searchBox()).toHaveValue('海辺 tags:ホラー ');
      await user.click(screen.getByRole('button', { name: '検索欄をクリア' }));

      expect(searchBox()).toHaveValue('');
      expect(cardNames()).toEqual([seaside?.name]);
      expect(requests()).toHaveLength(1);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(option('ホラー')).toHaveAccessibleName('ホラー（含む）');
    },
  );

  it(
    '`キー:値` で検索すると、左の絞り込みで同じ条件を選んだときと同じ検索になる',
    {
      meta: { criteria: ['scenarios.browse.keyword.key-syntax'] },
      timeout: 30_000,
    },
    async () => {
      const requestAfter = async (
        operate: (browse: Browse) => Promise<void>,
      ) => {
        const browse = await setupNarrowed();
        await operate(browse);
        await waitFor(() => expect(browse.requests()).toHaveLength(2));
        const request = browse.requests().at(-1);
        browse.unmount();
        return request;
      };
      const press =
        (find: () => HTMLElement) =>
        ({ user }: Browse) =>
          user.click(find());

      for (const { texts, operate, request } of [
        {
          texts: ['tags:ホラー', 'tag:ホラー'],
          operate: press(() => option('ホラー')),
          request: 'tags=horror',
        },
        {
          texts: ['system:エモクロアTRPG', 'systems:エモクロアTRPG'],
          operate: press(() => option('エモクロアTRPG')),
          request: 'systems=emo',
        },
        {
          texts: ['players:2-'],
          operate: (browse: Browse) => raiseMinimum(browse, 'プレイ人数'),
          request: 'minPlayer=2',
        },
        {
          texts: ['time:2-'],
          operate: (browse: Browse) => raiseMinimum(browse, 'プレイ時間'),
          request: 'minPlaytime=2',
        },
        {
          texts: ['is:fav'],
          operate: press(() => category('お気に入り')),
          request: 'is=fav',
        },
      ]) {
        expect(await requestAfter(operate)).toBe(request);
        for (const text of texts) {
          expect(await requestAfter((browse) => search(browse, text))).toBe(
            request,
          );
        }
      }
      // 作者は左の絞り込みに無いので、作者の条件で検索することだけを確かめる
      expect(
        await requestAfter((browse) => search(browse, 'author:山田')),
      ).toBe('author=山田');
    },
  );
});

describe('左の絞り込み', () => {
  it(
    'システム・タグ・分類は、押した時点で結果と URL が変わる',
    { meta: { criteria: ['scenarios.browse.filter.panel-immediate'] } },
    async () => {
      for (const { find, key, value } of [
        { find: () => option('CoC 6版'), key: 'systems', value: 'coc6' },
        { find: () => option('ホラー'), key: 'tags', value: 'horror' },
        { find: () => category('未プレイ'), key: 'is', value: 'unplayed' },
      ]) {
        const { user, lastUrl, requests, unmount } = await setupNarrowed();
        expect(cardNames()).toEqual(allNames);
        await user.click(find());
        await waitFor(() => expect(cardNames()).toEqual([seaside?.name]));
        expect(requests().at(-1)).toBe(`${key}=${value}`);
        await waitFor(() => expect(lastUrl()?.get(key)).toBe(value));
        unmount();
      }
    },
  );

  it(
    'システムとタグは「指定なし」「含む」「除外」の順に切り替わり、今の状態と次の操作を伝える',
    {
      meta: {
        criteria: [
          'scenarios.browse.filter.three-state',
          'scenarios.browse.a11y.filter-option-state',
          'scenarios.browse.a11y.filter-option-next',
        ],
      },
    },
    async () => {
      const { user } = await setupNarrowed();
      for (const name of ['クトゥルフ神話TRPG', 'ホラー']) {
        const row = option(name);
        const expectState = async (state: string, next: string) => {
          await waitFor(() =>
            expect(row).toHaveAccessibleName(`${name}（${state}）`),
          );
          expect(row).toHaveAccessibleDescription(next);
        };
        await expectState('指定なし', '押すと含むに切り替わります');
        await user.click(row);
        await expectState('含む', '押すと除外に切り替わります');
        expect(within(row).queryByText('除外')).not.toBeInTheDocument();
        await user.click(row);
        await expectState('除外', '押すと条件を解除します');
        expect(within(row).getByText('除外')).toBeVisible();
        await user.click(row);
        await expectState('指定なし', '押すと含むに切り替わります');
        expect(within(row).queryByText('除外')).not.toBeInTheDocument();
      }
    },
  );

  it(
    '条件を変えると、検索欄がその条件を表す `キー:値` に書き換わる',
    { meta: { criteria: ['scenarios.browse.filter.panel-syncs-keyword'] } },
    async () => {
      const browse = await setupNarrowed();
      const { user } = browse;
      const expectText = (text: string) =>
        waitFor(() => expect(searchBox()).toHaveValue(text));

      await user.click(option('エモクロアTRPG'));
      await expectText('system:エモクロアTRPG ');
      await user.click(option('ホラー'));
      await expectText('system:エモクロアTRPG tags:ホラー ');
      await user.click(category('お気に入り'));
      await expectText('system:エモクロアTRPG tags:ホラー is:fav ');
      await raiseMinimum(browse, 'プレイ人数');
      await expectText('system:エモクロアTRPG tags:ホラー players:2- is:fav ');
      await raiseMinimum(browse, 'プレイ時間');
      await expectText(
        'system:エモクロアTRPG tags:ホラー players:2- time:2- is:fav ',
      );
      await waitFor(() =>
        expect(option('ホラー')).toHaveAccessibleName('ホラー（含む）'),
      );
      await user.click(option('ホラー'));
      await expectText(
        'system:エモクロアTRPG -tags:ホラー players:2- time:2- is:fav ',
      );
    },
  );

  it(
    '「フィルターをクリア」で、左の条件と検索欄の文字がすべて外れ、条件なしの一覧になる',
    { meta: { criteria: ['scenarios.browse.filter.clear-all'] } },
    async () => {
      const { user, requests, lastUrl } = await setupNarrowed(
        '?q=海辺&author=山田&systems=coc7&notTags=horror&minPlayer=3&maxPlaytime=5&is=fav',
      );
      expect(cardNames()).toEqual([seaside?.name]);
      await user.click(
        filterPanel().getByRole('button', { name: 'フィルターをクリア' }),
      );

      await waitFor(() => expect(cardNames()).toEqual(allNames));
      expect(requests().at(-1)).toBe('');
      await waitFor(() => expect(lastUrl()?.toString()).toBe(''));
      expect(searchBox()).toHaveValue('');
      expect(option('クトゥルフ神話TRPG')).toHaveAccessibleName(
        'クトゥルフ神話TRPG（指定なし）',
      );
      expect(option('ホラー')).toHaveAccessibleName('ホラー（指定なし）');
      expect(filterPanel().getByText('1〜10人+')).toBeVisible();
      expect(filterPanel().getByText('1〜20時間+')).toBeVisible();
      expect(category('すべて')).toBeChecked();

      // 検索していない入力中の文字も消える
      await user.type(searchBox(), '港町');
      await user.click(
        filterPanel().getByRole('button', { name: 'フィルターをクリア' }),
      );
      expect(searchBox()).toHaveValue('');
      expect(cardNames()).toEqual(allNames);
    },
  );
});

describe('一覧の URL', () => {
  it(
    '条件と並び順を変えたあとの URL を開き直すと、同じ検索になり、検索欄と左の絞り込みにも同じ条件が出る',
    { meta: { criteria: ['scenarios.browse.url.restores'] } },
    async () => {
      const first = await setupNarrowed();
      await search(
        first,
        '海辺 author:山田 system:エモクロアTRPG tags:ホラー -tags:青春 players:2-4 time:3-6 is:played',
      );
      await waitFor(() => expect(cardNames()).toEqual([seaside?.name]));
      await chooseSort(first.user, '長時間順');
      await waitFor(() =>
        expect(first.lastUrl()?.get('sort')).toBe('playtime_desc'),
      );
      const sharedQuery = `?${first.lastUrl()}`;
      const request = first.requests().at(-1);
      const text = searchBox().getAttribute('value');
      first.unmount();

      const reopened = await setupNarrowed(sharedQuery);
      expect(cardNames()).toEqual([seaside?.name]);
      expect(reopened.requests()).toEqual([request]);
      expect(Object.fromEntries(new URLSearchParams(request))).toEqual({
        q: '海辺',
        author: '山田',
        systems: 'emo',
        tags: 'horror',
        notTags: 'youth',
        minPlayer: '2',
        maxPlayer: '4',
        minPlaytime: '3',
        maxPlaytime: '6',
        is: 'played',
        sort: 'playtime_desc',
      });
      expect(
        await screen.findByRole('combobox', { name: '並び替え' }),
      ).toHaveTextContent('長時間順');
      expect(searchBox()).toHaveValue(text);
      expect(text).toContain('海辺 author:山田');
      expect(option('エモクロアTRPG')).toHaveAccessibleName(
        'エモクロアTRPG（含む）',
      );
      expect(option('ホラー')).toHaveAccessibleName('ホラー（含む）');
      expect(option('青春')).toHaveAccessibleName('青春（除外）');
      expect(filterPanel().getByText('2〜4人')).toBeVisible();
      expect(filterPanel().getByText('3〜6時間')).toBeVisible();
      expect(category('プレイ済み')).toBeChecked();
    },
  );
});

describe('ブラウザの「戻る」', () => {
  it(
    '条件・並び順を変えるたびに、1つ前の条件・並び順の一覧に戻れる',
    { meta: { criteria: ['scenarios.browse.url.back-restores-conditions'] } },
    async () => {
      window.history.replaceState(null, '', '/scenarios');
      const { user } = setupScenarioBrowse({
        select: selectNarrowed,
        useBrowserHistory: true,
      });
      const sortLabel = () =>
        screen.getByRole('combobox', { name: '並び替え' });
      const expectList = async (
        search: string,
        names: (string | undefined)[],
        sort: string,
      ) => {
        await waitFor(() => expect(window.location.search).toBe(search));
        await waitFor(() => expect(cardNames()).toEqual(names));
        await waitFor(() => expect(sortLabel()).toHaveTextContent(sort));
      };
      const goBack = () => act(async () => window.history.back());

      await expectList('', allNames, '新着順');
      await user.click(option('ホラー'));
      await expectList('?tags=horror', [seaside?.name], '新着順');
      await chooseSort(user, '長時間順');
      await expectList(
        '?tags=horror&sort=playtime_desc',
        [seaside?.name],
        '長時間順',
      );
      await chooseSort(user, '短時間順');
      await expectList(
        '?tags=horror&sort=playtime_asc',
        [seaside?.name],
        '短時間順',
      );

      await goBack();
      await expectList(
        '?tags=horror&sort=playtime_desc',
        [seaside?.name],
        '長時間順',
      );
      await goBack();
      await expectList('?tags=horror', [seaside?.name], '新着順');
      await goBack();
      await expectList('', allNames, '新着順');
    },
  );
});

describe('左の絞り込みのスライダー', () => {
  it(
    '上の端を最大にすると、上限を制限なしとして、最大を超えるシナリオも出す',
    { meta: { criteria: ['scenarios.browse.filter.slider-max-unbounded'] } },
    async () => {
      const base = scenarios[0];
      if (isNil(base)) throw new Error('シナリオの見本がありません');
      const large = {
        ...base,
        scenarioId: 'large',
        name: '最大を超えるシナリオ',
        minPlayer: 25,
        maxPlayer: 30,
        minPlaytime: 15_000,
        maxPlaytime: 18_000,
      };
      const small = {
        ...base,
        scenarioId: 'small',
        name: '小さなシナリオ',
        minPlayer: 1,
        maxPlayer: 4,
        minPlaytime: 60,
        maxPlaytime: 240,
      };
      /** 検索 API と同じ変換で決めた上限以下から始まるシナリオを返す */
      const select = (query: URLSearchParams) => {
        const { playerCount, playtime } = toSearchParams(
          loadSearchParams(query),
        );
        return [large, small].filter(
          ({ minPlayer, minPlaytime }) =>
            minPlayer <= (playerCount?.max ?? Number.POSITIVE_INFINITY) &&
            minPlaytime <= (playtime?.max ?? Number.POSITIVE_INFINITY) * 60,
        );
      };

      for (const { name, query, below, atMax } of [
        {
          name: 'プレイ人数',
          query: '?minPlayer=3&maxPlayer=9',
          below: '3〜9人',
          atMax: '3〜10人+',
        },
        {
          name: 'プレイ時間',
          query: '?minPlaytime=3&maxPlaytime=19',
          below: '3〜19時間',
          atMax: '3〜20時間+',
        },
      ]) {
        const { user, unmount } = setupScenarioBrowse({
          searchParams: query,
          select,
        });
        await waitFor(() => expect(cardNames()).toEqual([small.name]));
        expect(filterPanel().getByText(below)).toBeVisible();

        const [, maximum] = await filterPanel().findAllByRole('slider', {
          name,
        });
        maximum?.focus();
        await user.keyboard('{ArrowRight}');
        await waitFor(() =>
          expect(cardNames()).toEqual([large.name, small.name]),
        );
        expect(filterPanel().getByText(atMax)).toBeVisible();
        unmount();
      }
    },
  );

  it(
    '動かしている間は結果も URL も変わらず、離した時点で変わる',
    { meta: { criteria: ['scenarios.browse.filter.slider-on-release'] } },
    async () => {
      // jsdom には大きさが無いので、スライダーの帯だけ幅 100px として扱う。
      const track = new DOMRect(0, 0, 100, 10);
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        track,
      );
      for (const [name, param] of [
        ['プレイ人数', 'minPlayer'],
        ['プレイ時間', 'minPlaytime'],
      ] as const) {
        const { user, requests, onUrlUpdate, lastUrl, unmount } =
          await setupNarrowed();
        const [minimum] = await filterPanel().findAllByRole('slider', { name });
        if (isNil(minimum)) throw new Error(`${name}のつまみがありません。`);
        const before = minimum.getAttribute('aria-valuenow');

        await user.pointer([
          { keys: '[MouseLeft>]', target: minimum, coords: { x: 0, y: 5 } },
          { target: minimum, coords: { x: 50, y: 5 } },
        ]);
        await waitFor(() =>
          expect(minimum).not.toHaveAttribute('aria-valuenow', before),
        );
        await act(
          () => new Promise((resolve) => setTimeout(resolve, HOLD_DURATION_MS)),
        );
        expect(requests()).toEqual(['']);
        expect(onUrlUpdate).not.toHaveBeenCalled();
        expect(cardNames()).toEqual(allNames);

        const moved = minimum.getAttribute('aria-valuenow');
        await user.pointer({
          keys: '[/MouseLeft]',
          target: minimum,
          coords: { x: 50, y: 5 },
        });
        await waitFor(() => expect(cardNames()).toEqual([seaside?.name]));
        expect(requests()).toEqual(['', `${param}=${moved}`]);
        await waitFor(() => expect(lastUrl()?.get(param)).toBe(moved));
        unmount();
      }
    },
  );
});
