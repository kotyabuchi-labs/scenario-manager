import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exampleDeletions } from './__mocks__/deletionMocks';
import { FeedbackDeletions } from './_components/FeedbackDeletions';
import FeedbackDeletionsError from './error';
import FeedbackDeletionsLoading from './loading';

import {
  listPane,
  MODERATOR,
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
vi.mock(
  'next/cache',
  async () => (await import('@/__tests__/helpers/nextServerMocks')).cacheMock,
);

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const URL_PATH = '/feedback/deletions';
const logPage = () =>
  within(screen.getByRole('region', { name: '削除の記録' }));
const records = () =>
  logPage()
    .getAllByRole('article')
    .map((article) => article.textContent);

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('削除の記録', () => {
  it(
    '運営は、一覧の「削除の記録」から開き、一覧に戻れる',
    { meta: { criteria: ['feedback.deletion-log.entry'] } },
    async () => {
      const { follow } = await setupFeedback({ viewer: MODERATOR });

      await follow(listPane().getByRole('link', { name: '削除の記録' }));

      expect(window.location.pathname).toBe(URL_PATH);
      expect(
        logPage().getByRole('heading', { level: 1, name: '削除の記録' }),
      ).toBeVisible();

      await follow(logPage().getByRole('link', { name: '一覧に戻る' }));
      expect(window.location.pathname).toBe('/feedback');
    },
  );

  it(
    '運営以外には一覧に入口を出さず、直接開いてもページが見つからない',
    { meta: { criteria: ['feedback.access.deletion-log-page-hidden'] } },
    async () => {
      await setupFeedback();
      expect(listPane().getByRole('heading', { level: 1 })).toBeVisible();
      expect(screen.queryByRole('link', { name: '削除の記録' })).toBeNull();

      const member = { url: URL_PATH, deletions: exampleDeletions };
      for (const options of [member, { ...member, viewer: null }]) {
        await expect(setupFeedback(options)).rejects.toMatchObject({
          digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
        });
      }
    },
  );

  it(
    '削除の新しい順に、元の内容と、理由・削除した人・日時を表示する',
    {
      meta: {
        criteria: [
          'feedback.deletion-log.contents',
          'feedback.deletion-log.withdrawn-user',
        ],
      },
    },
    async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
      await setupFeedback({
        url: URL_PATH,
        viewer: MODERATOR,
        deletions: exampleDeletions.toReversed(),
      });

      expect(records()).toEqual([
        'その他12月31日 10:02 に削除いっしょに遊べる人を探しています' +
          '削除の理由みなとさんが削除個人の連絡先が書かれていたため' +
          '連絡はこちらまでお願いします。\n（連絡先）' +
          'あかねさん ・ 12月30日 21:14 に投稿',
        '不具合12月28日 12:31 に削除テスト' +
          '削除の理由みなとさんが削除試しに送ったもので、中身が無かったため' +
          'テストテスト' +
          'そらさん ・ 12月28日 9:40 に投稿',
        '機能要望12月21日 8:16 に削除もっとちゃんと作って' +
          '削除の理由こはるさんが削除ほかの利用者を名指しで中傷する内容だったため' +
          '（ほかの利用者を中傷する文が続く）' +
          '退会した利用者 ・ 12月20日 23:55 に投稿',
      ]);
      expect(logPage().getByText('3')).toHaveTextContent('3件');

      // 日本時間で年が変わると、去年の日時には年を付ける
      vi.setSystemTime(new Date('2026-12-31T15:00:00Z'));
      cleanup();
      render(<FeedbackDeletions deletions={exampleDeletions.slice(0, 1)} />);
      expect(logPage().getByText('2026年12月31日 10:02')).toBeVisible();
    },
  );

  it(
    '1件も無いときは、その旨を表示する',
    { meta: { criteria: ['feedback.deletion-log.empty'] } },
    async () => {
      await setupFeedback({ url: URL_PATH, viewer: MODERATOR });

      expect(logPage().getByText('削除の記録はありません')).toBeVisible();
      expect(logPage().queryByRole('article')).toBeNull();
    },
  );

  it(
    '見出しの印と一覧への戻り道は、読み込み中と取得できなかったときも出す',
    { meta: { criteria: ['feedback.deletion-log.header'] } },
    () => {
      const screens = [
        <FeedbackDeletions key="ready" deletions={exampleDeletions} />,
        <FeedbackDeletionsLoading key="loading" />,
        <FeedbackDeletionsError key="error" error={null} retry={vi.fn()} />,
      ];
      for (const element of screens) {
        const { unmount } = render(element);
        expect(
          screen.getByRole('heading', { level: 1, name: '削除の記録' }),
        ).toBeVisible();
        expect(screen.getByText('運営だけに公開')).toBeVisible();
        expect(screen.getByText('1年間保存')).toBeVisible();
        expect(
          screen.getByRole('link', { name: '一覧に戻る' }),
        ).toHaveAttribute('href', '/feedback');
        unmount();
      }
    },
  );

  it(
    '取得できなかったときはその旨を表示し、「再試行」で取得し直す',
    {
      meta: {
        criteria: ['feedback.error.deletion-log-load-failed'],
        commonEvidence: [
          'feedback-deletions-load-failure',
          'feedback-deletions-load-failure-retry-button',
        ],
      },
    },
    async () => {
      await createForEachCase({
        setUp: () => undefined,
        tearDown: () => {
          cleanup();
          window.history.replaceState(null, '', '/');
        },
      })(
        ['/feedback_deletions', '/rpc/get_current_user', '認証'],
        async (cause) => {
          let isDown = true;
          const { user } = await setupFeedback({
            url: URL_PATH,
            viewer: MODERATOR,
            deletions: exampleDeletions,
            isAuthDown: () => isDown && cause === '認証',
            respond: ({ url }) =>
              isDown && url.includes(cause)
                ? Response.json({ message: 'down' }, { status: 500 })
                : undefined,
          });
          const failure = '削除の記録を取得できませんでした';
          const alert = screen.getByRole('alert');
          expect(alert).toHaveTextContent(failure);
          expect(alert).not.toHaveTextContent(/down|ログイン/);
          expect(screen.queryByText('削除の記録はありません')).toBeNull();
          const retry = () => screen.getByRole('button', { name: '再試行' });

          await user.click(retry());
          expect(await screen.findByText(failure)).toBeVisible();

          isDown = false;
          await user.click(retry());

          await waitFor(() => expect(records()).toHaveLength(3));
          expect(screen.queryByText(failure)).toBeNull();
        },
      );
    },
  );
});
