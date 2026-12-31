import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { quickSearchRows } from '../../../../.storybook/mocks/scenarioQuickSearch';
import { ScenarioQuickSearch } from './ScenarioQuickSearch';

import { makeQueryClient } from '@/lib/queryClient';

const fetcher = vi.fn<(url: string) => Promise<Response>>();
const onOpen = vi.fn();

const respond = (count: number, totalCount = count) =>
  Response.json({ scenarios: quickSearchRows.slice(0, count), totalCount });

/** 応答を、テストの好きなときに返せるようにする。 */
const holdResponse = () => {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve: (response: Response) => resolve(response) };
};

const setup = () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={makeQueryClient({ retry: false })}>
      <ScenarioQuickSearch onOpen={onOpen} />
    </QueryClientProvider>,
  );
  return { user, input: screen.getByRole('combobox', { name: 'シナリオ名' }) };
};

const requestedParams = () =>
  fetcher.mock.calls.map(([url]) => {
    const { pathname, searchParams } = new URL(url, 'https://example.com');
    return { pathname, q: '', ...Object.fromEntries(searchParams) };
  });

const selectedOption = () => screen.getByRole('option', { selected: true });

beforeEach(() => {
  vi.stubGlobal('fetch', fetcher);
  fetcher.mockImplementation(async () => respond(3));
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetcher.mockReset();
  onOpen.mockReset();
});

describe('ScenarioQuickSearch', () => {
  it(
    '名前の一部を入力すると、Enter を押さなくても、新しい登録順に5件までを検索して並べる',
    { meta: { criteria: ['scenarios.quick-search.result.incremental'] } },
    async () => {
      fetcher.mockImplementation(async () => respond(5, 12));
      const { user, input } = setup();
      await user.type(input, '深海');

      expect(
        await screen.findByRole('option', { name: /深海より還る声/ }),
      ).toBeVisible();
      expect(
        screen
          .getAllByRole('option')
          .slice(0, 5)
          .map((option) => option.textContent),
      ).toEqual(
        quickSearchRows
          .slice(0, 5)
          .map(({ name, system }) =>
            expect.stringContaining(`${system.name} ${name}`),
          ),
      );
      // 一覧と同じ検索を使い、並びと件数だけを指定する
      expect(requestedParams()).toEqual([
        {
          pathname: '/api/scenarios/search',
          q: '深海',
          sort: 'newest',
          limit: '5',
        },
      ]);
    },
  );

  it(
    '一覧の検索欄の書き方で入力しても、その文字のままシナリオ名として検索する',
    { meta: { criteria: ['scenarios.quick-search.result.plain-words'] } },
    async () => {
      const { input } = setup();
      for (const text of ['tags:ホラー', '-短編']) {
        fireEvent.change(input, { target: { value: text } });
        await waitFor(() => expect(requestedParams().at(-1)?.q).toBe(text));
        expect(Object.keys(requestedParams().at(-1) ?? {}).sort()).toEqual([
          'limit',
          'pathname',
          'q',
          'sort',
        ]);
      }
    },
  );

  it(
    '結果の行には、画像・システム名・シナリオ名だけを出す',
    { meta: { criteria: ['scenarios.quick-search.result.row'] } },
    async () => {
      const [row] = quickSearchRows;
      fetcher.mockImplementation(async () =>
        Response.json({
          scenarios: [
            {
              ...row,
              description: '真犯人は司書',
              scenarioTags: [{ tag: { tagId: 't', name: 'ロスト' } }],
            },
          ],
          totalCount: 1,
        }),
      );
      const { user, input } = setup();
      await user.type(input, '深海');

      const option = await screen.findByRole('option');
      expect(option).toHaveAccessibleName('クトゥルフ神話TRPG 深海より還る声');
      expect(option.querySelector('img')?.getAttribute('src')).toContain(
        'scenario-umibe',
      );
      expect(screen.queryByText('真犯人は司書')).toBeNull();
      expect(screen.queryByText('ロスト')).toBeNull();
    },
  );

  it(
    '空か空白だけのときは検索せず、結果も見つからない知らせも出さない',
    { meta: { criteria: ['scenarios.quick-search.result.blank'] } },
    async () => {
      const { user, input } = setup();
      await user.type(input, ' 　');
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(fetcher).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      // 検索したあとに消しても、前の結果を残さない
      await user.type(input, '深海');
      expect(await screen.findAllByRole('option')).toHaveLength(3);
      await user.click(screen.getByRole('button', { name: '入力を消す' }));
      expect(screen.queryByRole('option')).toBeNull();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      expect(input).toHaveFocus();
    },
  );

  it(
    '前の入力の結果があとから届いても、最後の入力の結果だけを出す',
    { meta: { criteria: ['scenarios.quick-search.result.latest-only'] } },
    async () => {
      const first = holdResponse();
      fetcher
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce(respond(1));
      const { input } = setup();
      fireEvent.change(input, { target: { value: '深' } });
      await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
      fireEvent.change(input, { target: { value: '深海より' } });
      expect(await screen.findAllByRole('option')).toHaveLength(1);

      first.resolve(respond(5, 12));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.getAllByRole('option')).toHaveLength(1);
    },
  );

  it('入力を変えてすぐに前の入力の結果が届いても、出さない', async () => {
    const first = holdResponse();
    fetcher
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(respond(1));
    const { input } = setup();
    fireEvent.change(input, { target: { value: '深' } });
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());

    // 次の検索を始めるまでの待ち時間の間に届く
    fireEvent.change(input, { target: { value: '深海より' } });
    first.resolve(respond(5, 12));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fetcher).toHaveBeenCalledOnce();
    expect(screen.queryByRole('option')).toBeNull();
    expect(await screen.findAllByRole('option')).toHaveLength(1);
  });

  it('待ち時間の間に元の言葉へ戻しても、その言葉で検索し直す', async () => {
    fetcher.mockReturnValueOnce(holdResponse().promise);
    const { input } = setup();
    fireEvent.change(input, { target: { value: '深海' } });
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    fireEvent.change(input, { target: { value: '深海の' } });
    fireEvent.change(input, { target: { value: '深海' } });

    expect(await screen.findAllByRole('option')).toHaveLength(3);
  });

  it(
    '前の結果が無い検索の間は、検索していることを出す',
    { meta: { criteria: ['scenarios.quick-search.result.searching'] } },
    async () => {
      const next = holdResponse();
      fetcher.mockReturnValueOnce(next.promise);
      const { user, input } = setup();
      await user.type(input, '深海');
      expect(screen.getByRole('status')).toHaveTextContent('検索しています');
      await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
      expect(screen.getByRole('status')).toHaveTextContent('検索しています');

      next.resolve(respond(2));
      expect(await screen.findAllByRole('option')).toHaveLength(2);
      expect(screen.queryByText('検索しています')).toBeNull();
    },
  );

  it(
    '6件以上あると、同じ言葉で一覧を開く行と総件数を出す',
    { meta: { criteria: ['scenarios.quick-search.result.see-all'] } },
    async () => {
      fetcher.mockImplementation(async () => respond(5, 12));
      const { user, input } = setup();
      await user.type(input, ' 深海 & 館 ');

      const seeAll = await screen.findByRole('option', {
        name: '「深海 & 館」の検索結果をすべて見る 12件',
      });
      expect(screen.getAllByRole('option').at(-1)).toBe(seeAll);
      await user.click(seeAll);
      const [href] = onOpen.mock.lastCall ?? [];
      const url = new URL(href, 'https://example.com');
      expect(url.pathname).toBe('/scenarios');
      expect([...url.searchParams]).toEqual([['q', '深海 & 館']]);
    },
  );

  it(
    '5件以下のときは、結果をすべて見る行を出さない',
    { meta: { criteria: ['scenarios.quick-search.result.see-all-hidden'] } },
    async () => {
      fetcher.mockImplementation(async () => respond(5));
      const { user, input } = setup();
      await user.type(input, '深海');
      expect(await screen.findAllByRole('option')).toHaveLength(5);
      expect(screen.queryByText(/すべて見る/)).toBeNull();
    },
  );

  it(
    '一致するものが無いと、見つからないことと次にすることを出す',
    { meta: { criteria: ['scenarios.quick-search.error.not-found'] } },
    async () => {
      fetcher.mockImplementation(async () => respond(0));
      const { user, input } = setup();
      await user.type(input, '深海魚の夢');
      expect(
        await screen.findByText(
          'シナリオが見つかりません。名前を確かめてください。',
        ),
      ).toBeVisible();
      expect(screen.queryByRole('option')).toBeNull();
    },
  );

  it(
    '検索に失敗すると、入力を残したまま失敗と再試行を出し、見つからない知らせは出さない',
    { meta: { criteria: ['scenarios.quick-search.error.failed'] } },
    async () => {
      fetcher.mockImplementation(
        async () => new Response(null, { status: 500 }),
      );
      const { user, input } = setup();
      await user.type(input, '深海');
      expect(
        await screen.findByText('シナリオを検索できませんでした'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(input).toHaveValue('深海');
      expect(screen.queryByText(/見つかりません/)).toBeNull();
    },
  );

  it(
    '再試行を押すと、同じ言葉でもう一度検索して結果を出す',
    { meta: { criteria: ['scenarios.quick-search.error.retry'] } },
    async () => {
      fetcher.mockImplementationOnce(
        async () => new Response(null, { status: 500 }),
      );
      const { user, input } = setup();
      await user.type(input, '深海');
      await user.click(await screen.findByRole('button', { name: '再試行' }));

      expect(await screen.findAllByRole('option')).toHaveLength(3);
      expect(requestedParams().map(({ q }) => q)).toEqual(['深海', '深海']);
      expect(screen.queryByRole('alert')).toBeNull();
      // 押したボタンは消えるので、続けて選べる入力欄に戻す
      expect(input).toHaveFocus();
    },
  );

  it(
    '100文字まで入力でき、それより長くは入力できない',
    { meta: { criteria: ['scenarios.quick-search.limit.length'] } },
    async () => {
      const { user, input } = setup();
      await user.click(input);
      await user.paste('海'.repeat(100));
      expect(input).toHaveValue('海'.repeat(100));
      await user.type(input, '底');
      expect(input).toHaveValue('海'.repeat(100));
    },
  );

  it(
    '先頭の行が選ばれ、入力欄にフォーカスを置いたまま上下で選んで Enter で開ける',
    { meta: { criteria: ['scenarios.quick-search.a11y.keyboard-select'] } },
    async () => {
      const { user, input } = setup();
      await user.type(input, '深海');
      await screen.findAllByRole('option');
      expect(selectedOption()).toHaveTextContent('深海より還る声');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        selectedOption().id,
      );

      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
      expect(selectedOption()).toHaveTextContent('深海図書館の司書');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        selectedOption().id,
      );
      expect(input).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(onOpen).toHaveBeenCalledExactlyOnceWith(
        `/scenarios/${quickSearchRows[1]?.scenarioId}`,
      );
    },
  );

  it('行を選んだあとに言葉を変えて元に戻すと、また先頭の行が選ばれる', async () => {
    const { user, input } = setup();
    await user.type(input, '深海');
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}');
    expect(selectedOption()).toHaveTextContent('深海図書館の司書');

    await user.type(input, 'の{Backspace}');
    await waitFor(() =>
      expect(selectedOption()).toHaveTextContent('深海より還る声'),
    );
  });

  it(
    '入力した言葉の検索が終わる前に Enter を押しても、前の言葉の結果を開かない',
    {
      meta: { criteria: ['scenarios.quick-search.a11y.enter-while-searching'] },
    },
    async () => {
      const { user, input } = setup();
      await user.type(input, '深海');
      await screen.findAllByRole('option');

      const next = holdResponse();
      fetcher.mockImplementation(() => next.promise);
      // 検索を始める前と、応答を待つ間の両方で押す
      await user.type(input, 'の');
      await user.keyboard('{Enter}{ArrowDown}{Enter}');
      await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
      await user.keyboard('{Enter}{ArrowDown}{Enter}');
      expect(onOpen).not.toHaveBeenCalled();

      next.resolve(respond(1));
      await waitFor(() =>
        expect(screen.getAllByRole('option')).toHaveLength(1),
      );
      await user.keyboard('{Enter}');
      expect(onOpen).toHaveBeenCalledOnce();
    },
  );

  it(
    '日本語の変換中のキーは、行の選択や移動に使わない',
    { meta: { criteria: ['scenarios.quick-search.a11y.ime'] } },
    async () => {
      const { user, input } = setup();
      await user.type(input, '深海');
      await screen.findAllByRole('option');

      fireEvent.compositionStart(input);
      for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) {
        // 既定の動作を止めないので、変換の操作として働く
        expect(fireEvent.keyDown(input, { key, isComposing: true })).toBe(true);
        expect(selectedOption()).toHaveTextContent('深海より還る声');
      }
      expect(onOpen).not.toHaveBeenCalled();
    },
  );

  it(
    '検索が終わるたびに、件数か見つからないことを status で、失敗を alert で伝える',
    { meta: { criteria: ['scenarios.quick-search.a11y.announce'] } },
    async () => {
      const { user, input } = setup();
      const status = screen.getByRole('status');
      fetcher.mockImplementation(async () => respond(5, 12));
      await user.type(input, '深');
      await waitFor(() =>
        expect(status).toHaveTextContent('12件見つかりました'),
      );

      // 同じ件数でも読み上げ直されるよう、検索の間は空にする
      await user.type(input, '海');
      expect(status).toBeEmptyDOMElement();
      await waitFor(() =>
        expect(status).toHaveTextContent('12件見つかりました'),
      );

      fetcher.mockImplementation(async () => respond(0));
      await user.type(input, '魚');
      await waitFor(() =>
        expect(status).toHaveTextContent('シナリオが見つかりません'),
      );

      fetcher.mockImplementation(
        async () => new Response(null, { status: 500 }),
      );
      await user.type(input, '群');
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'シナリオを検索できませんでした',
      );
      expect(status).toBeEmptyDOMElement();
    },
  );
});
