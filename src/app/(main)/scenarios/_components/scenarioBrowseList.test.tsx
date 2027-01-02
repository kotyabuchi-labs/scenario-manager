import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthPopupListener } from '../../_components/MainLayoutContent/AuthPopupListener';
import { setFavoriteForCurrentUserAction } from '../[id]/actions';
import {
  createScenario,
  guestCategoryCounts,
  scenarios,
} from './ScenarioListPanel/fixtures';

import {
  cardNames,
  chooseSort,
  filterPanel,
  searchBox,
  setupScenarioBrowse,
} from '@/__tests__/helpers/scenarioBrowse';
import { AUTH_FLOW_ID_KEY } from '@/lib/authReturnTo';
import { ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const { useAuth, routerPush, signInWithOAuth } = vi.hoisted(() => ({
  useAuth: vi.fn(),
  routerPush: vi.fn(),
  signInWithOAuth: vi.fn(),
}));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ push: routerPush, refresh: vi.fn() }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));
vi.mock('../[id]/actions', () => ({
  setFavoriteForCurrentUserAction: vi.fn(),
}));

const FETCH_ERROR_MESSAGE = 'シナリオの一覧を取得できませんでした';

const manyScenarios = Array.from({ length: 45 }, (_, index) =>
  createScenario({
    scenarioId: `01K${String(index + 1).padStart(23, '0')}`,
    name: `シナリオ${index + 1}番`,
  }),
);
const manyNames = manyScenarios.map(({ name }) => name);

const failedResponse = () => new Response(null, { status: 500 });

const loadMoreButton = () =>
  screen.queryByRole('button', { name: 'もっと見る' });

/** status の領域でいま知らせている文 */
const announced = () =>
  screen
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .filter((text) => text !== '');

beforeEach(() => {
  useAuth.mockReturnValue({
    user: { userId: 'viewer' },
    isAuthenticated: true,
    isNewUser: false,
  });
  vi.mocked(setFavoriteForCurrentUserAction).mockReset();
});

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

describe('シナリオ一覧の表示', () => {
  it(
    '21件以上あると最初に20件と「もっと見る」を出し、件数には総件数を出す',
    {
      meta: {
        criteria: [
          'scenarios.browse.list.first-page',
          'scenarios.browse.list.total-count',
        ],
      },
    },
    async () => {
      setupScenarioBrowse({ select: () => manyScenarios });
      await screen.findByText('検索結果：45件');
      expect(screen.getByText('45')).toBeVisible();
      expect(cardNames()).toEqual(manyNames.slice(0, 20));
      expect(loadMoreButton()).toBeVisible();
    },
  );

  it(
    '「もっと見る」で続きを最大20件ずつ下に足し、すべて出すとボタンを消す',
    {
      meta: {
        criteria: [
          'scenarios.browse.list.load-more',
          'scenarios.browse.list.load-more-ends',
        ],
      },
    },
    async () => {
      const { user } = setupScenarioBrowse({ select: () => manyScenarios });
      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      await waitFor(() => expect(cardNames()).toEqual(manyNames.slice(0, 40)));

      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      await waitFor(() => expect(cardNames()).toEqual(manyNames));
      expect(loadMoreButton()).not.toBeInTheDocument();
    },
  );

  it(
    '表示できる結果がまだ無い間は、カードの代わりに読み込み中の枠を出す',
    { meta: { criteria: ['scenarios.browse.list.initial-loading'] } },
    async () => {
      const { fetcher } = setupScenarioBrowse();
      // 検索 API の応答はまだ届いていない
      expect(fetcher).toHaveBeenCalledOnce();
      expect(screen.getByRole('status', { name: '検索中' })).toBeVisible();
      expect(cardNames()).toEqual([]);

      await waitFor(() =>
        expect(cardNames()).toEqual(scenarios.map(({ name }) => name)),
      );
      expect(
        screen.queryByRole('status', { name: '検索中' }),
      ).not.toBeInTheDocument();
    },
  );

  it(
    '条件や並び順を変えて取り直している間は、前のカードを残して「検索中」を status で知らせる',
    {
      meta: {
        criteria: [
          'scenarios.browse.list.refetch-keeps-results',
          'scenarios.browse.a11y.searching-status',
        ],
      },
    },
    async () => {
      const [first, second, third] = scenarios.map((scenario) => [scenario]);
      const { user, fetcher } = setupScenarioBrowse({
        select: (query) =>
          (query.has('sort') ? third : query.has('q') ? second : first) ?? [],
      });
      await waitFor(() => expect(cardNames()).toEqual([first?.[0]?.name]));
      const respond = fetcher.getMockImplementation();

      const holdNextFetch = () => {
        const { promise, resolve } = Promise.withResolvers<void>();
        fetcher.mockImplementationOnce(async (...args) => {
          await promise;
          return respond?.(...args) ?? failedResponse();
        });
        return resolve;
      };
      const searching = () =>
        screen
          .queryAllByRole('status')
          .filter(({ textContent }) => textContent === '検索中');

      const finishSearch = holdNextFetch();
      await user.type(searchBox(), '黄昏{Enter}');
      await waitFor(() => expect(searching()).toHaveLength(1));
      expect(cardNames()).toEqual([first?.[0]?.name]);
      await act(async () => finishSearch());
      await waitFor(() => expect(cardNames()).toEqual([second?.[0]?.name]));
      expect(searching()).toHaveLength(0);

      const finishSort = holdNextFetch();
      await chooseSort(user, '古い順');
      await waitFor(() => expect(searching()).toHaveLength(1));
      expect(cardNames()).toEqual([second?.[0]?.name]);
      await act(async () => finishSort());
      await waitFor(() => expect(cardNames()).toEqual([third?.[0]?.name]));
      expect(searching()).toHaveLength(0);
    },
  );

  it(
    '条件を変えて検索が終わると、フォーカスを動かさずに新しい総件数を status で知らせる。最初に開いたときは知らせない',
    { meta: { criteria: ['scenarios.browse.a11y.result-count'] } },
    async () => {
      const { user, requests } = setupScenarioBrowse({
        select: (query) =>
          query.get('q') === '黄昏' ? manyScenarios : scenarios,
      });
      await waitFor(() => expect(cardNames()).toHaveLength(scenarios.length));
      expect(announced()).toEqual([]);
      // 領域ごと差し込むと読み上げられないので、条件を変える前からある領域の中身が変わることを確かめる
      const region = within(
        screen.getByRole('region', { name: 'シナリオ' }),
      ).getByRole('status');

      await user.type(searchBox(), '黄昏{Enter}');
      await waitFor(() => expect(announced()).toEqual(['検索結果：45件']));
      expect(region).toHaveTextContent('検索結果：45件');
      expect(searchBox()).toHaveFocus();
      // 読み進めたときに、同じ件数を2回読ませない
      expect(screen.getAllByText('検索結果：45件')).toHaveLength(1);

      await user.clear(searchBox());
      await user.type(searchBox(), '海{Enter}');
      await waitFor(() => expect(announced()).toEqual(['検索結果：6件']));

      // 取得済みの条件に変えて、件数が同じでも知らせ直す
      const [before] = region.children;
      const requestCount = requests().length;
      await user.clear(searchBox());
      await user.keyboard('{Enter}');
      await waitFor(() => expect(region.children[0]).not.toBe(before));
      expect(announced()).toEqual(['検索結果：6件']);
      expect(requests()).toHaveLength(requestCount);
    },
  );

  it(
    '詳細を開いて左に縮めた一覧でも、条件を変えて検索が終わると新しい総件数を status で知らせる',
    { meta: { criteria: ['scenarios.browse.a11y.result-count'] } },
    async () => {
      const { user } = setupScenarioBrowse({
        isDetailOpen: true,
        searchParams: '?tags=horror',
        select: (query) => (query.has('tags') ? scenarios : manyScenarios),
      });
      await screen.findByText('検索結果：6件');
      expect(announced()).toEqual([]);

      await user.click(
        screen.getByRole('button', { name: /^条件「.*」を外す$/ }),
      );
      await waitFor(() => expect(announced()).toEqual(['検索結果：45件']));
    },
  );

  it(
    '絞り込みのシートで条件を変えたときは、シートの中の status で新しい総件数を知らせる',
    { meta: { criteria: ['scenarios.browse.a11y.result-count'] } },
    async () => {
      const { user } = setupScenarioBrowse({
        select: (query) => (query.has('systems') ? manyScenarios : scenarios),
      });
      await screen.findByText('検索結果：6件');
      await user.click(screen.getByRole('button', { name: '絞り込み' }));
      const sheet = within(
        await screen.findByRole('dialog', { name: '絞り込み' }),
      );
      const region = sheet.getByRole('status');
      expect(region).toBeEmptyDOMElement();

      await user.click(
        sheet.getByRole('checkbox', { name: /^エモクロアTRPG（/ }),
      );
      await waitFor(() => expect(region).toHaveTextContent('検索結果：45件'));
      expect(screen.getAllByText('検索結果：45件')).toHaveLength(1);

      await user.click(sheet.getByRole('button', { name: '45件を表示' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(announced()).toEqual([]);
      expect(screen.getByText('検索結果：45件')).toBeVisible();
    },
  );

  it('「もっと見る」に失敗してやり直しても、条件が同じなら件数を知らせ直さない', async () => {
    const { user, fetcher } = setupScenarioBrowse({
      select: () => manyScenarios,
    });
    await screen.findByText('検索結果：45件');
    await user.type(searchBox(), '海{Enter}');
    await waitFor(() => expect(announced()).toEqual(['検索結果：45件']));
    const text = screen.getByText('検索結果：45件');

    fetcher.mockResolvedValueOnce(failedResponse());
    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    const alert = within(await screen.findByRole('alert'));
    expect(text).toBeInTheDocument();
    await user.click(alert.getByRole('button', { name: '再試行' }));
    await waitFor(() => expect(cardNames()).toHaveLength(40));
    expect(screen.getByText('検索結果：45件')).toBe(text);
  });

  it('条件を変えた検索に失敗したら、前の条件の件数を知らせない', async () => {
    const { user, fetcher } = setupScenarioBrowse();
    await screen.findByText('検索結果：6件');

    fetcher.mockResolvedValueOnce(failedResponse());
    await user.type(searchBox(), '海{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      FETCH_ERROR_MESSAGE,
    );
    expect(announced()).toEqual([]);

    await user.click(screen.getByRole('button', { name: '再試行' }));
    await waitFor(() => expect(announced()).toEqual(['検索結果：6件']));
  });

  it(
    '0件だと見つからないことと2つのボタンを出し、「条件をリセット」で条件なしの一覧に戻る',
    {
      meta: {
        criteria: [
          'scenarios.browse.list.empty',
          'scenarios.browse.list.empty-reset',
        ],
      },
    },
    async () => {
      const { user, lastUrl, requests } = setupScenarioBrowse({
        searchParams: '?q=存在しない&systems=coc7&tags=horror&minPlayer=3',
        select: (query) => (query.has('q') ? [] : scenarios),
      });
      expect(
        await screen.findByText('条件に一致するシナリオが見つかりませんでした'),
      ).toBeVisible();
      expect(
        screen.getByRole('link', { name: 'シナリオを登録する' }),
      ).toBeVisible();
      expect(searchBox()).not.toHaveValue('');

      await user.click(screen.getByRole('button', { name: '条件をリセット' }));

      await waitFor(() =>
        expect(cardNames()).toEqual(scenarios.map(({ name }) => name)),
      );
      expect(requests().at(-1)).toBe('');
      await waitFor(() => expect(lastUrl()?.toString()).toBe(''));
      expect(searchBox()).toHaveValue('');
      expect(
        screen.getByRole('checkbox', {
          name: 'クトゥルフ神話TRPG（指定なし）',
        }),
      ).not.toBeChecked();
      expect(
        screen.getByRole('checkbox', { name: 'ホラー（指定なし）' }),
      ).not.toBeChecked();
      expect(screen.getByText('1〜10人+')).toBeVisible();
    },
  );

  it(
    '0件の表示の「シナリオを登録する」から、登録の画面へ移れる',
    { meta: { criteria: ['scenarios.browse.list.empty-register-to-form'] } },
    async () => {
      setupScenarioBrowse({ select: () => [] });
      expect(
        await screen.findByRole('link', { name: 'シナリオを登録する' }),
      ).toHaveAttribute('href', '/scenarios/new');
    },
  );

  it(
    '並び替えの選択肢は、新着順・古い順・短時間順・長時間順の4つ',
    { meta: { criteria: ['scenarios.browse.sort.options'] } },
    async () => {
      const { user, requests } = setupScenarioBrowse();
      await user.click(
        await screen.findByRole('combobox', { name: '並び替え' }),
      );
      const options = await screen.findAllByRole('option');
      expect(options.map(({ textContent }) => textContent)).toEqual([
        '新着順',
        '古い順',
        '短時間順',
        '長時間順',
      ]);
      await user.keyboard('{Escape}');

      for (const [name, sort] of [
        ['古い順', 'sort=oldest'],
        ['短時間順', 'sort=playtime_asc'],
        ['長時間順', 'sort=playtime_desc'],
      ] as const) {
        await chooseSort(user, name);
        await waitFor(() => expect(requests().at(-1)).toBe(sort));
        await waitFor(() =>
          expect(
            screen.getByRole('combobox', { name: '並び替え' }),
          ).toHaveTextContent(name),
        );
      }
      await chooseSort(user, '新着順');
      await waitFor(() =>
        expect(
          screen.getByRole('combobox', { name: '並び替え' }),
        ).toHaveTextContent('新着順'),
      );
    },
  );

  it(
    'カードから開く詳細の URL に、一覧の条件と並び順を含める',
    {
      meta: { criteria: ['scenarios.browse.url.detail-link-keeps-conditions'] },
    },
    async () => {
      const conditions =
        'systems=coc7,emo&tags=horror&minPlayer=2&maxPlaytime=6&q=海&author=山田&is=fav&notTags=youth&sort=oldest';
      setupScenarioBrowse({ searchParams: `?${conditions}` });
      const link = await screen.findByRole('link', {
        name: '海辺のあいまいな約束',
      });
      const { pathname, searchParams } = new URL(
        link.getAttribute('href') ?? '',
        'http://localhost',
      );
      expect(pathname).toBe('/scenarios/01K00000000000000000000SEA');
      expect(Object.fromEntries(searchParams)).toEqual(
        Object.fromEntries(new URLSearchParams(conditions)),
      );
    },
  );
});

describe('お気に入りの状態の取得の失敗', () => {
  it(
    'カードを未登録として見せずに知らせ、「再試行」で確認できると状態を出す',
    { meta: { criteria: ['scenarios.browse.error.favorite-state'] } },
    async () => {
      let isUnknown = true;
      const { user } = setupScenarioBrowse({
        select: () =>
          scenarios.map((scenario) => ({
            ...scenario,
            isFavorite: isUnknown ? null : true,
          })),
      });
      const favorites = () =>
        screen.queryAllByRole('button', { name: /お気に入り$/ });

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('お気に入りの状態を確認できませんでした');
      expect(cardNames()).toEqual(scenarios.map(({ name }) => name));
      expect(favorites()).toEqual([]);

      isUnknown = false;
      await user.click(within(alert).getByRole('button', { name: '再試行' }));
      await waitFor(() => expect(favorites()).toHaveLength(scenarios.length));
      for (const favorite of favorites())
        expect(favorite).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('「もっと見る」で続きを取得している間、「再試行」を読み込み中にしない', async () => {
    const { user, fetcher } = setupScenarioBrowse({
      select: () =>
        manyScenarios.map((scenario) => ({ ...scenario, isFavorite: null })),
    });
    const retry = await screen.findByRole('button', { name: '再試行' });
    fetcher.mockImplementationOnce(() => new Promise<Response>(() => {}));
    await user.click(screen.getByRole('button', { name: 'もっと見る' }));
    await waitFor(() => expect(loadMoreButton()).not.toBeInTheDocument());
    expect(retry).toHaveTextContent('再試行');
    expect(retry).not.toHaveTextContent('読み込み中...');
  });
});

describe('シナリオの取得の失敗', () => {
  it(
    '最初の取得の失敗を alert で知らせ、「再試行」が成功すると結果を出す。続きの失敗でも表示済みのカードを残す',
    {
      meta: {
        criteria: [
          'scenarios.browse.error.retry',
          'scenarios.browse.a11y.fetch-failed-alert',
        ],
      },
    },
    async () => {
      let isFailing = true;
      const { user, fetcher } = setupScenarioBrowse({
        select: () => {
          if (isFailing) throw new Error('取得の失敗');
          return manyScenarios;
        },
      });

      const firstAlert = await screen.findByRole('alert');
      expect(firstAlert).toHaveTextContent(FETCH_ERROR_MESSAGE);
      expect(cardNames()).toEqual([]);
      isFailing = false;
      await user.click(
        within(firstAlert).getByRole('button', { name: '再試行' }),
      );
      await waitFor(() => expect(cardNames()).toEqual(manyNames.slice(0, 20)));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      isFailing = true;
      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      const nextAlert = await screen.findByRole('alert');
      expect(nextAlert).toHaveTextContent(FETCH_ERROR_MESSAGE);
      expect(cardNames()).toEqual(manyNames.slice(0, 20));
      const failedUrl = fetcher.mock.lastCall?.[0];

      isFailing = false;
      await user.click(
        within(nextAlert).getByRole('button', { name: '再試行' }),
      );
      await waitFor(() => expect(cardNames()).toEqual(manyNames.slice(0, 40)));
      expect(fetcher.mock.lastCall?.[0]).toBe(failedUrl);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it(
    '並び順や条件を変えた取得に失敗しても、表示済みのカードを残して失敗を知らせる',
    { meta: { criteria: ['scenarios.browse.error.fetch-failed-named'] } },
    async () => {
      let isFailing = false;
      vi.mocked(setFavoriteForCurrentUserAction).mockResolvedValue(
        ok(undefined),
      );
      const { user, fetcher, requests } = setupScenarioBrowse({
        select: (query) => {
          if (isFailing) throw new Error('取得の失敗');
          return query.get('sort') === 'oldest'
            ? manyScenarios.toReversed()
            : manyScenarios;
        },
      });
      const shownNames = manyNames.slice(0, 20);
      await waitFor(() => expect(cardNames()).toEqual(shownNames));

      isFailing = true;
      await chooseSort(user, '古い順');
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(FETCH_ERROR_MESSAGE);
      expect(cardNames()).toEqual(shownNames);
      expect(screen.getByText('検索結果：45件')).toBeInTheDocument();
      expect(loadMoreButton()).not.toBeInTheDocument();
      // 続けて条件を変えた取得にも失敗しても、残したカードは消えない。
      await user.type(searchBox(), '海辺{Enter}');
      await waitFor(() => expect(requests().at(-1)).toContain('q=海辺'));
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          FETCH_ERROR_MESSAGE,
        ),
      );
      expect(cardNames()).toEqual(shownNames);

      // 残したカードのお気に入りも、保存した状態になる。
      const favorite = () =>
        screen.getAllByRole('button', { name: /お気に入り/ })[0] as HTMLElement;
      await user.click(favorite());
      await waitFor(() =>
        expect(favorite()).toHaveAttribute('aria-pressed', 'true'),
      );

      // 再試行の応答を待つ間も、押したボタンが残ってフォーカスを失わない。
      isFailing = false;
      const response = Promise.withResolvers<void>();
      const search = fetcher.getMockImplementation();
      fetcher.mockImplementationOnce(async (...args) => {
        await response.promise;
        return search?.(...args) ?? failedResponse();
      });
      const retry = await screen.findByRole('button', { name: '再試行' });
      await user.click(retry);
      await waitFor(() => expect(retry).toHaveTextContent('再取得中...'));
      expect(retry).toHaveFocus();
      expect(cardNames()).toEqual(shownNames);
      response.resolve();
      await waitFor(() =>
        expect(cardNames()).toEqual(manyNames.toReversed().slice(0, 20)),
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it(
    '条件が長すぎると検索せず、alert で知らせて、それまでの結果と入力を残す',
    {
      meta: {
        criteria: [
          'scenarios.browse.validation.query-too-long#wide-list',
          'scenarios.browse.a11y.query-too-long-alert',
        ],
      },
    },
    async () => {
      const { user, fetcher, onUrlUpdate } = setupScenarioBrowse();
      await waitFor(() => expect(cardNames()).toHaveLength(scenarios.length));
      fetcher.mockClear();
      const submit = async (text: string) => {
        await user.clear(searchBox());
        await user.click(searchBox());
        await user.paste(text);
        await user.keyboard('{Enter}');
      };

      // 「q=」を足して 8001 文字
      const tooLong = 'a'.repeat(7999);
      await submit(tooLong);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。',
      );
      expect(fetcher).not.toHaveBeenCalled();
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(cardNames()).toHaveLength(scenarios.length);
      expect(searchBox()).toHaveValue(tooLong);

      // ちょうど 8000 文字なら検索する
      await submit('a'.repeat(7998));
      await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
      );

      // 左の絞り込みで条件を足して超えたときも、同じように知らせる
      await waitFor(() => expect(cardNames()).toHaveLength(scenarios.length));
      fetcher.mockClear();
      onUrlUpdate.mockClear();
      await user.click(
        filterPanel().getByRole('checkbox', {
          name: 'エモクロアTRPG（指定なし）',
        }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。',
      );
      expect(fetcher).not.toHaveBeenCalled();
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(cardNames()).toHaveLength(scenarios.length);
      expect(searchBox()).toHaveValue(`${'a'.repeat(7998)} `);
    },
  );

  it(
    '縮めた一覧の絞り込みで条件が長すぎると検索せず、ダイアログの中で知らせて、それまでの結果と選んだ条件を残す',
    {
      meta: {
        criteria: ['scenarios.browse.validation.query-too-long#compact-filter'],
      },
    },
    async () => {
      // 「q=」と合わせてちょうど 8000 文字
      const { user, fetcher, onUrlUpdate } = setupScenarioBrowse({
        isDetailOpen: true,
        searchParams: `?q=${'a'.repeat(7998)}`,
      });
      const rowNames = () =>
        screen
          .getAllByRole('link')
          .filter((link) => link.hasAttribute('data-scenario-id'))
          .map(({ textContent }) => textContent);
      await waitFor(() => expect(rowNames()).toHaveLength(6));
      const shownRows = rowNames();
      fetcher.mockClear();

      await user.click(screen.getByRole('button', { name: /^絞り込み/ }));
      const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
      await user.click(
        within(dialog).getByRole('checkbox', {
          name: 'エモクロアTRPG（指定なし）',
        }),
      );
      await user.click(
        within(dialog).getByRole('button', { name: 'この条件で表示' }),
      );

      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        '検索条件が多すぎます。条件をいくつか外してから、もう一度お試しください。',
      );
      expect(dialog).toBeVisible();
      expect(
        within(dialog).getByRole('checkbox', { name: /^エモクロアTRPG（/ }),
      ).toBeChecked();
      expect(fetcher).not.toHaveBeenCalled();
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(rowNames()).toEqual(shownRows);
    },
  );
});

describe('一覧のカードのお気に入り', () => {
  const favoriteButton = () =>
    screen.findByRole('button', {
      name: '「海辺のあいまいな約束」をお気に入り',
    });

  it(
    '未ログインで押すとログインを案内し、選択状態は変わらない',
    {
      meta: {
        criteria: ['scenarios.browse.access.guest-favorite-prompts-login'],
      },
    },
    async () => {
      useAuth.mockReturnValue({
        user: null,
        isAuthenticated: false,
        isNewUser: false,
      });
      const { user } = setupScenarioBrowse();
      const button = await favoriteButton();
      await user.click(button);

      const dialog = await screen.findByRole('dialog', {
        name: 'ログイン / 新規登録',
      });
      expect(dialog).toHaveTextContent(
        'お気に入りに追加するにはログインが必要です。',
      );
      expect(button).toHaveAttribute('aria-pressed', 'false');
      expect(setFavoriteForCurrentUserAction).not.toHaveBeenCalled();
    },
  );

  it(
    '押すと応答を待たずに切り替わり、保存すると別の条件の一覧でも同じ状態になる',
    {
      meta: {
        criteria: [
          'scenarios.browse.favorite.card-toggle#add',
          'scenarios.browse.favorite.other-lists-follow',
        ],
      },
    },
    async () => {
      const save = Promise.withResolvers<Result<void, SaveFailure>>();
      vi.mocked(setFavoriteForCurrentUserAction).mockReturnValueOnce(
        save.promise,
      );
      const { user, fetcher } = setupScenarioBrowse({
        select: (query) =>
          query.has('q') ? scenarios.toReversed() : scenarios,
      });
      // 別の条件の一覧も先に開いておく（お気に入りにする前の状態で取得済み）
      await favoriteButton();
      await user.type(searchBox(), '海{Enter}');
      await waitFor(() =>
        expect(cardNames().at(-1)).toBe('海辺のあいまいな約束'),
      );
      // 保存したあとの取り直しは終わらせず、取得済みの一覧に反映されることを確かめる
      fetcher.mockImplementation(() => new Promise<Response>(() => {}));

      const button = await favoriteButton();
      expect(button).toHaveAttribute('aria-pressed', 'false');
      await user.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(button).toHaveAttribute('aria-busy', 'true');

      await act(async () => save.resolve(ok(undefined)));
      await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'false'));
      await user.clear(searchBox());
      await user.type(searchBox(), '{Enter}');
      await waitFor(() => expect(cardNames()[0]).toBe('海辺のあいまいな約束'));
      expect(await favoriteButton()).toHaveAttribute('aria-pressed', 'true');
    },
  );
});

describe('一覧からのログイン', () => {
  it(
    '分類やカードのお気に入りの案内からログインすると、押す前の条件と並び順の一覧に戻る',
    {
      meta: {
        criteria: [
          'auth.return.original-page#scenarios-prompt',
          'scenarios.browse.access.login-returns-to-list',
        ],
      },
    },
    async () => {
      useAuth.mockReturnValue({
        user: null,
        isAuthenticated: false,
        isNewUser: false,
      });
      signInWithOAuth.mockResolvedValue({
        data: { url: 'https://discord.test/login' },
        error: null,
      });
      vi.stubGlobal('open', () => ({ closed: false, close: () => {} }));
      const entries = [
        () => filterPanel().getByRole('radio', { name: /^お気に入り/ }),
        () =>
          screen.getByRole('button', {
            name: '「海辺のあいまいな約束」をお気に入り',
          }),
      ];

      for (const entry of entries) {
        routerPush.mockClear();
        window.history.replaceState(null, '', '/scenarios?q=海');
        const { user, unmount } = setupScenarioBrowse({
          useBrowserHistory: true,
          categoryCounts: guestCategoryCounts,
          beside: <AuthPopupListener />,
        });
        await screen.findByRole('button', {
          name: '「海辺のあいまいな約束」をお気に入り',
        });
        // 開いたあとに変えた並び順も、戻り先に含める
        await chooseSort(user, '短時間順');
        await waitFor(() =>
          expect(window.location.search).toContain('sort=playtime_asc'),
        );

        await user.click(entry());
        await user.click(
          await screen.findByRole('button', { name: 'Discordで続ける' }),
        );
        await screen.findByRole('dialog', { name: 'Discordでログイン中' });
        const channel = new BroadcastChannel('auth');
        channel.postMessage({
          flow: {
            provider: 'discord',
            isPopup: true,
            linkFrom: null,
            id: window.sessionStorage.getItem(AUTH_FLOW_ID_KEY),
          },
          type: 'success',
          redirectTo: '/home',
          isNewUser: false,
        });
        channel.close();

        await waitFor(() => expect(routerPush).toHaveBeenCalledOnce());
        const returned = new URL(
          routerPush.mock.lastCall?.[0],
          window.location.origin,
        );
        expect(returned.pathname).toBe('/scenarios');
        expect(Object.fromEntries(returned.searchParams)).toEqual({
          q: '海',
          sort: 'playtime_asc',
        });
        unmount();
      }
    },
  );
});
