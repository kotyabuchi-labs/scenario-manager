import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { feedbackViewerId } from './__mocks__/feedbackMocks';

import {
  card,
  cards,
  cardTitles,
  createPost,
  detailPane,
  filterPanel,
  listPane,
  setupFeedback,
} from '@/__tests__/helpers/feedbackPages';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';

vi.mock(
  '@/lib/supabase/server',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer,
);
vi.mock(
  '@/lib/supabase/client',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseBrowser,
);
vi.mock('next/link', async (importOriginal) =>
  (await import('@/__tests__/helpers/nextServerMocks')).createLinkMock(
    await importOriginal(),
  ),
);
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  ...(await import('@/__tests__/helpers/nextServerMocks')).navigationMock,
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const mine = { userId: feedbackViewerId };

/** 状態を1つずつ持つ7件。番号の大きいほど新しい */
const postsByStatus = [
  createPost(1, '新規の声', { status: 'NEW' }),
  createPost(2, '検討中の声', { status: 'TRIAGED' }),
  createPost(3, '対応予定の声', { status: 'PLANNED' }),
  createPost(4, '対応中の声', { status: 'IN_PROGRESS' }),
  createPost(5, '完了の声', { status: 'DONE' }),
  createPost(6, '対応しない声', { status: 'WONT_FIX' }),
  createPost(7, '重複の声', { status: 'DUPLICATE' }),
];
const postsByCategory = [
  createPost(1, '壊れている', { category: 'BUG', ...mine }),
  createPost(2, 'ほしい機能', { category: 'FEATURE' }),
  createPost(3, '押しにくい', { category: 'UI_UX' }),
  createPost(4, 'そのほか', { category: 'OTHER' }),
  createPost(5, '終わった不具合', { category: 'BUG', status: 'DONE' }),
];

const waitForTitles = (titles: string[]) =>
  waitFor(() => expect(cardTitles()).toEqual(titles));
const chooseSort = (name: string) =>
  within(screen.getByRole('radiogroup', { name: '並び替え' })).getByRole(
    'radio',
    { name },
  );
const searchBox = () =>
  screen.getByRole('searchbox', { name: 'フィードバックを検索' });
const clearButton = () =>
  filterPanel().queryByRole('button', { name: '条件をクリア' });

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('一覧の絞り込み', () => {
  it(
    '状態を指定せずに開くと、対応が終わっていない投稿だけが並ぶ',
    { meta: { criteria: ['feedback.list.default-statuses'] } },
    async () => {
      await setupFeedback({ posts: postsByStatus });

      await waitForTitles([
        '対応中の声',
        '対応予定の声',
        '検討中の声',
        '新規の声',
      ]);
    },
  );

  it(
    '状態のチェックを変えると、チェックした状態の投稿だけが並ぶ',
    { meta: { criteria: ['feedback.list.filter-status'] } },
    async () => {
      const { user } = await setupFeedback({ posts: postsByStatus });
      const toggle = (name: RegExp) =>
        user.click(filterPanel().getByRole('checkbox', { name }));

      for (const name of [/^新規/, /^検討中/, /^対応予定/]) await toggle(name);
      await waitForTitles(['対応中の声']);

      await toggle(/^完了/);
      await waitForTitles(['完了の声', '対応中の声']);
      await toggle(/^対応中/);
      await waitForTitles(['完了の声']);
      await toggle(/^対応しない/);
      await toggle(/^重複/);
      await toggle(/^完了/);
      await waitForTitles(['重複の声', '対応しない声']);
      await toggle(/^対応しない/);
      await toggle(/^重複/);
      await waitForTitles([]);
    },
  );

  it(
    '種類を1つ選ぶと、その種類の投稿だけが並ぶ',
    { meta: { criteria: ['feedback.list.filter-category'] } },
    async () => {
      const { user } = await setupFeedback({ posts: postsByCategory });
      await waitForTitles([
        'そのほか',
        '押しにくい',
        'ほしい機能',
        '壊れている',
      ]);

      for (const [category, title] of [
        ['不具合', '壊れている'],
        ['機能要望', 'ほしい機能'],
        ['画面・操作性', '押しにくい'],
        ['その他', 'そのほか'],
      ] as const) {
        await user.click(
          filterPanel().getByRole('radio', {
            name: new RegExp(`^${category}`),
          }),
        );
        await waitForTitles([title]);
      }
    },
  );

  it(
    '「自分の投稿だけ」をオンにすると、自分が送った投稿だけが並ぶ',
    { meta: { criteria: ['feedback.list.filter-mine'] } },
    async () => {
      const { user } = await setupFeedback({ posts: postsByCategory });
      await waitFor(() => expect(cards()).toHaveLength(4));

      await user.click(
        filterPanel().getByRole('switch', { name: '自分の投稿だけ' }),
      );

      await waitForTitles(['壊れている']);
    },
  );

  it(
    '種類と状態の各項目に、当てはまる投稿の件数が出る',
    { meta: { criteria: ['feedback.list.filter-counts'] } },
    async () => {
      await setupFeedback({
        posts: [
          createPost(1, 'a', { category: 'BUG', status: 'NEW' }),
          createPost(2, 'b', { category: 'BUG', status: 'DONE' }),
          createPost(3, 'c', { category: 'BUG', status: 'DONE' }),
          createPost(4, 'd', { category: 'FEATURE', status: 'NEW' }),
          createPost(5, 'e', { category: 'FEATURE', status: 'PLANNED' }),
          createPost(6, 'f', { category: 'UI_UX', status: 'WONT_FIX' }),
        ],
      });

      const names = (role: 'radio' | 'checkbox') =>
        filterPanel()
          .getAllByRole(role)
          .map((item) => item.closest('label')?.textContent);
      const category = within(
        filterPanel().getByRole('radiogroup', { name: '種類' }),
      );
      for (const name of [
        /^すべて\s*6件$/,
        /^不具合\s*3件$/,
        /^機能要望\s*2件$/,
        /^画面・操作性\s*1件$/,
        /^その他\s*0件$/,
      ]) {
        expect(category.getByRole('radio', { name })).toBeInTheDocument();
      }
      for (const name of [
        /^新規\s*2件$/,
        /^検討中\s*0件$/,
        /^対応予定\s*1件$/,
        /^対応中\s*0件$/,
        /^完了\s*2件$/,
        /^対応しない\s*1件$/,
        /^重複\s*0件$/,
      ]) {
        expect(
          filterPanel().getByRole('checkbox', { name }),
        ).toBeInTheDocument();
      }
      expect(names('radio')).toHaveLength(5);
      expect(names('checkbox')).toHaveLength(7);
    },
  );

  it(
    '検索欄に語を入れて Enter を押すと、題名か詳細にその語を含む投稿だけが並ぶ',
    { meta: { criteria: ['feedback.list.search-on-enter'] } },
    async () => {
      const { user } = await setupFeedback({
        posts: [
          createPost(1, 'タグ検索を直してほしい', { description: '説明' }),
          createPost(2, '別の題名', { description: '絞り込みのタグが消える' }),
          createPost(3, '関係のない声', { description: '説明' }),
          createPost(4, '割引を100%にしたい', { description: '説明' }),
          createPost(5, '100件ずつ見たい', { description: '説明' }),
        ],
      });
      await waitFor(() => expect(cards()).toHaveLength(5));

      await user.type(searchBox(), 'タグ');
      expect(cards()).toHaveLength(5);
      await user.keyboard('{Enter}');
      await waitForTitles(['別の題名', 'タグ検索を直してほしい']);

      // 記号は、検索の特別な文字としてではなく、そのままの文字として探す
      await user.clear(searchBox());
      await user.type(searchBox(), '0%{Enter}');
      await waitForTitles(['割引を100%にしたい']);
    },
  );

  it(
    '既定と違う条件を選んだときだけ「条件をクリア」が出て、押すとすべて既定に戻る',
    { meta: { criteria: ['feedback.list.clear'] } },
    async () => {
      const { user } = await setupFeedback({ posts: postsByCategory });
      const all = ['そのほか', '押しにくい', 'ほしい機能', '壊れている'];
      await waitForTitles(all);
      expect(clearButton()).not.toBeInTheDocument();

      const bug = () => filterPanel().getByRole('radio', { name: /^不具合/ });
      const done = () => filterPanel().getByRole('checkbox', { name: /^完了/ });
      const onlyMine = () =>
        filterPanel().getByRole('switch', { name: '自分の投稿だけ' });
      const changes = [
        () => user.click(bug()),
        () => user.click(done()),
        () => user.click(onlyMine()),
        () => user.type(searchBox(), '壊れ{Enter}'),
      ];
      // どの条件も、1つだけ変えたときに戻せる
      for (const change of changes) {
        await change();
        await user.click(
          await filterPanel().findByRole('button', { name: '条件をクリア' }),
        );
        await waitFor(() => expect(clearButton()).not.toBeInTheDocument());
      }

      for (const change of changes) await change();
      await waitForTitles(['壊れている']);
      await user.click(
        await filterPanel().findByRole('button', { name: '条件をクリア' }),
      );

      await waitForTitles(all);
      expect(
        filterPanel().getByRole('radio', { name: /^すべて/ }),
      ).toBeChecked();
      expect(done()).not.toBeChecked();
      expect(onlyMine()).not.toBeChecked();
      expect(searchBox()).toHaveValue('');
      expect(clearButton()).not.toBeInTheDocument();
    },
  );

  it(
    '条件と並び順を変えた URL を別のタブで開くと、同じ条件の一覧になる',
    { meta: { criteria: ['feedback.list.url-shareable'] } },
    async () => {
      const target = { category: 'BUG', status: 'DONE', ...mine } as const;
      const { user, openWrittenUrl } = await setupFeedback({
        posts: [
          createPost(1, '古いタグの声', { ...target, voteCount: 5 }),
          createPost(2, '新しいタグの声', target),
          createPost(3, '語が違う声', target),
          createPost(4, '他人のタグの声', { ...target, userId: 'other' }),
          createPost(5, '種類が違うタグの声', { ...target, category: 'OTHER' }),
          createPost(6, '状態が違うタグの声', { ...target, status: 'PLANNED' }),
        ],
      });
      await user.click(filterPanel().getByRole('radio', { name: /^不具合/ }));
      await user.click(filterPanel().getByRole('checkbox', { name: /^完了/ }));
      await user.click(
        filterPanel().getByRole('checkbox', { name: /^対応予定/ }),
      );
      await user.click(
        filterPanel().getByRole('switch', { name: '自分の投稿だけ' }),
      );
      await user.type(searchBox(), 'タグ{Enter}');
      await user.click(chooseSort('新着順'));
      const expected = ['新しいタグの声', '古いタグの声'];
      await waitForTitles(expected);

      await openWrittenUrl();

      await waitForTitles(expected);
      expect(
        filterPanel().getByRole('radio', { name: /^不具合/ }),
      ).toBeChecked();
      expect(
        filterPanel().getByRole('checkbox', { name: /^完了/ }),
      ).toBeChecked();
      expect(
        filterPanel().getByRole('checkbox', { name: /^対応予定/ }),
      ).not.toBeChecked();
      expect(
        filterPanel().getByRole('switch', { name: '自分の投稿だけ' }),
      ).toBeChecked();
      expect(searchBox()).toHaveValue('タグ');
      expect(chooseSort('新着順')).toBeChecked();
    },
  );
});

describe('一覧の並び順', () => {
  const posts = [
    createPost(1, '一番古い', { voteCount: 3, commentCount: 2 }),
    createPost(2, '二番目', { voteCount: 9, commentCount: 2 }),
    createPost(3, '三番目', { voteCount: 3, commentCount: 10 }),
    createPost(4, '一番新しい', { voteCount: 0, commentCount: 0 }),
  ];
  const byVotes = ['二番目', '三番目', '一番古い', '一番新しい'];

  it(
    '並び順を指定せずに開くと、票の多い順に並ぶ',
    { meta: { criteria: ['feedback.vote.sort.default'] } },
    async () => {
      await setupFeedback({ posts });

      await waitForTitles(byVotes);
      expect(chooseSort('投票数順')).toBeChecked();
    },
  );

  it(
    '新着順にすると新しい順に、投票数順に戻すと票の多い順に並ぶ',
    {
      meta: {
        criteria: ['feedback.list.sort-newest', 'feedback.vote.sort.by-count'],
      },
    },
    async () => {
      const { user } = await setupFeedback({ posts });
      await waitForTitles(byVotes);

      await user.click(chooseSort('新着順'));
      await waitForTitles(['一番新しい', '三番目', '二番目', '一番古い']);

      await user.click(chooseSort('投票数順'));
      await waitForTitles(byVotes);
    },
  );

  it(
    'コメント数順にすると、コメントの多い順に並び、同じ数なら新しいものが先になる',
    { meta: { criteria: ['feedback.list.sort-comments'] } },
    async () => {
      const { user } = await setupFeedback({ posts });
      await waitForTitles(byVotes);

      await user.click(chooseSort('コメント数順'));

      await waitForTitles(['三番目', '二番目', '一番古い', '一番新しい']);
    },
  );
});

describe('一覧の表示', () => {
  const END = 'すべてのフィードバックを表示しました';
  const manyPosts = Array.from({ length: 41 }, (_, index) =>
    createPost(index + 1, `声${index + 1}`),
  );
  const newestTitles = (count: number) =>
    manyPosts
      .toReversed()
      .slice(0, count)
      .map(({ title }) => title);

  it(
    '20件ずつ表示し、すべて表示し終えると、その旨を出す',
    {
      meta: {
        criteria: ['feedback.list.load-more', 'feedback.list.load-end'],
      },
    },
    async () => {
      const { user } = await setupFeedback({ posts: manyPosts });
      const more = () => screen.getByRole('button', { name: 'もっと見る' });

      await waitForTitles(newestTitles(20));
      expect(screen.queryByText(END)).not.toBeInTheDocument();
      await user.click(more());
      await waitForTitles(newestTitles(40));
      expect(screen.queryByText(END)).not.toBeInTheDocument();
      await user.click(more());

      await waitForTitles(newestTitles(41));
      expect(await screen.findByText(END)).toBeVisible();
      expect(
        screen.queryByRole('button', { name: 'もっと見る' }),
      ).not.toBeInTheDocument();
    },
  );

  it(
    '見出しの右に条件に合う件数を出し、変わると読み上げる',
    {
      meta: {
        criteria: [
          'feedback.list.result-count-in-heading',
          'feedback.a11y.result-count-announced',
        ],
      },
    },
    async () => {
      const { user } = await setupFeedback({ posts: manyPosts });
      const count = await screen.findByText('41件', {
        selector: '[aria-live="polite"]',
      });
      const headingRow = screen.getByRole('heading', {
        level: 1,
        name: 'みんなのフィードバック',
      }).parentElement;
      expect(headingRow).toContainElement(count);
      expect(headingRow).toHaveTextContent(
        /^みんなのフィードバック\s*41\s*41件$/,
      );

      await user.type(searchBox(), '声4{Enter}');

      // 読み上げられるよう、件数を入れる要素は作り直さずに中身だけを変える
      await waitFor(() => expect(count).toHaveTextContent(/^3件$/));
      expect(count).toBeInTheDocument();
    },
  );

  it(
    '投稿が1件も無いときと、条件に合う投稿が無いときで、違う文を出す',
    {
      meta: {
        criteria: ['feedback.list.empty-none', 'feedback.list.empty-filtered'],
      },
    },
    async () => {
      const none = 'まだフィードバックがありません';
      const filtered = '条件に合うフィードバックはありません';
      await setupFeedback({ posts: [] });
      expect(await screen.findByRole('heading', { name: none })).toBeVisible();
      expect(screen.queryByText(filtered)).not.toBeInTheDocument();

      cleanup();
      await setupFeedback({
        posts: [createPost(1, '完了の声', { status: 'DONE' })],
      });
      expect(
        await screen.findByRole('heading', { name: filtered }),
      ).toBeVisible();
      expect(screen.queryByText(none)).not.toBeInTheDocument();
    },
  );

  it(
    '一覧が空なら「フィードバックを送る」から投稿の画面を開ける',
    { meta: { criteria: ['feedback.list.empty-post'] } },
    async () => {
      const posts = [
        [],
        [createPost(1, '完了の声', { status: 'DONE' as const })],
      ];
      for (const [index, stored] of posts.entries()) {
        if (index > 0) cleanup();
        const { user } = await setupFeedback({ posts: stored });
        await user.click(
          await screen.findByRole('button', { name: 'フィードバックを送る' }),
        );
        expect(
          await screen.findByRole('dialog', { name: 'フィードバックを送る' }),
        ).toBeVisible();
      }
    },
  );

  it(
    'カードに投稿の内容を出し、自分の投稿だけに印を付ける',
    {
      meta: {
        criteria: ['feedback.list.card', 'feedback.list.card-mine'],
      },
    },
    async () => {
      await setupFeedback({
        posts: [
          createPost(1, '他人の声', {
            status: 'PLANNED',
            category: 'UI_UX',
            description: 'ボタンが小さくて押しにくいです。',
            createdAt: '2025-03-04T15:30:00Z',
            commentCount: 12,
            userId: 'user-rin',
            user: { userId: 'user-rin', nickname: 'りん', image: null },
          }),
          createPost(2, '自分の声', {
            ...mine,
            user: { ...mine, nickname: 'わたし', image: null },
          }),
        ],
      });
      await waitForTitles(['自分の声', '他人の声']);

      const others = card('他人の声');
      for (const text of [
        '対応予定',
        '画面・操作性',
        'ボタンが小さくて押しにくいです。',
        'りん',
        '2025年3月5日',
      ]) {
        expect(others.getByText(text)).toBeVisible();
      }
      expect(others.getByText('コメント').parentElement).toHaveTextContent(
        /^コメント12件$/,
      );
      expect(others.queryByText('あなたの投稿')).not.toBeInTheDocument();
      expect(card('自分の声').getByText('あなたの投稿')).toBeVisible();
    },
  );

  it(
    'カードの題名を押すと、その投稿の詳細が開く',
    { meta: { criteria: ['feedback.list.open-detail'] } },
    async () => {
      const { follow } = await setupFeedback({
        posts: [createPost(1, '選ばない声'), createPost(2, '選ぶ声')],
      });
      await waitForTitles(['選ぶ声', '選ばない声']);

      await follow(card('選ぶ声').getByRole('link', { name: '選ぶ声' }));

      expect(
        detailPane().getByRole('heading', { level: 1, name: '選ぶ声' }),
      ).toBeVisible();
    },
  );

  it(
    '取得に失敗すると再試行を出し、押すと取得し直す',
    { meta: { criteria: ['feedback.error.list-fetch-failed-short#first'] } },
    async () => {
      let isDown = true;
      const { user } = await setupFeedback({
        posts: [createPost(1, '届いた声')],
        respond: (request) =>
          isDown && new URL(request.url).pathname.endsWith('/feedbacks')
            ? Response.json({ message: 'down' }, { status: 500 })
            : undefined,
      });
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'フィードバックの一覧を取得できませんでした',
      );

      isDown = false;
      await user.click(within(alert).getByRole('button', { name: '再試行' }));

      await waitForTitles(['届いた声']);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );
});

describe('利用者を確認できないとき', () => {
  it(
    '一覧も詳細もログインを案内せず、取得の失敗と再試行を出し、直れば取り直せる',
    { meta: { criteria: ['feedback.error.viewer-unavailable'] } },
    async () => {
      const post = createPost(1, '届いた声');
      const failure = {
        '/feedback': 'フィードバックの一覧を取得できませんでした',
        [`/feedback/${post.feedbackId}`]:
          'フィードバックを取得できませんでした',
      };
      const urls = Object.entries(failure);
      await createForEachCase({
        setUp: () => undefined,
        tearDown: () => vi.restoreAllMocks(),
      })(
        [
          ...urls.map(([url, message]) => ({ cause: '認証', url, message })),
          ...urls.map(([url, message]) => ({ cause: 'DB', url, message })),
        ],
        async ({ cause, url, message }) => {
          let isDown = true;
          const { user } = await setupFeedback({
            url,
            posts: [post],
            isAuthDown: () => isDown && cause === '認証',
            respond: (request) =>
              isDown &&
              cause === 'DB' &&
              request.url.includes('/rpc/get_current_user')
                ? Response.json({ message: 'down' }, { status: 500 })
                : undefined,
          });
          const pane = () => (url === '/feedback' ? listPane() : detailPane());
          expect(await pane().findByText(message)).toBeVisible();
          expect(
            screen.queryByText(/ログインが必要です/),
          ).not.toBeInTheDocument();

          isDown = false;
          await user.click(pane().getByRole('button', { name: '再試行' }));
          expect(
            await pane().findByRole('heading', { name: '届いた声' }),
          ).toBeVisible();
          expect(pane().queryByText(message)).not.toBeInTheDocument();
        },
      );
    },
  );
});

describe('未ログインの一覧', () => {
  it(
    '投稿の代わりにログインの案内を出す',
    { meta: { criteria: ['feedback.access.guest-list-login-required'] } },
    async () => {
      await setupFeedback({
        viewer: null,
        posts: [createPost(1, '見えない声')],
      });

      expect(
        screen.getByText('フィードバックを見るにはログインが必要です'),
      ).toBeVisible();
      expect(cards()).toHaveLength(0);
      expect(screen.queryByText('見えない声')).not.toBeInTheDocument();
    },
  );
});
