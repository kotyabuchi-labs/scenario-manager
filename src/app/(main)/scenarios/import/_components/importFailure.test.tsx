import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { systems, tags } from '../../_components/ScenarioListPanel/fixtures';
import * as adapter from '../../adapter';
import { boothParsed } from '../__fixtures__/parsedScenario';
import { ImportPageContent } from './ImportPageContent';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getCurrentUser } from '@/db/currentUser';
import { getCurrentUserId } from '@/lib/currentUser';
import { checkRateLimit } from '@/lib/rateLimit';
import { err, ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';

/** 画面から Server Action までを通す。差し替えるのは DB・利用者の確認・配布ページへの通信。 */

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('../../adapter');
vi.mock('@/db/currentUser');
vi.mock('@/lib/currentUser');
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

vi.setConfig({ testTimeout: 60_000 });

const BOOTH_URL = boothParsed.sourceUrl;
const TALTO_URL = 'https://talto.cc/projects/abcdefghijklmnop';
const BOOTH_PAGE = `<script type="application/ld+json">${JSON.stringify({
  '@type': 'Product',
  name: '霧の向こうの灯台',
  brand: { name: '灯台文庫' },
})}</script>`;
const PARSE_FAILED =
  'ページを読み込めませんでした。URLを確認するか、手動で入力してください';
const LIMIT_MESSAGE = 'しばらく時間をおいてから再度お試しください';

const fetchPage = vi.fn<typeof fetch>();
/** 回数の制限は利用者ごとに数えるので、test ごとに別の利用者にする。 */
let viewerCount = 0;
const viewerId = () => `import-viewer-${viewerCount}`;

const setUp = () => {
  viewerCount += 1;
  vi.mocked(getCurrentUserId).mockResolvedValue(ok(viewerId()));
  vi.mocked(getCurrentUser).mockResolvedValue(
    ok({ userId: viewerId(), role: 'MEMBER' } as UserRow),
  );
  vi.mocked(adapter.checkScenarioNameDuplicate).mockResolvedValue(
    ok({ isDuplicate: false }),
  );
  vi.mocked(adapter.checkDistributeUrlDuplicate).mockResolvedValue(
    ok({ isDuplicate: false }),
  );
  vi.mocked(adapter.createScenario).mockResolvedValue(
    ok({ scenarioId: 'created' }),
  );
  fetchPage.mockImplementation(async () => new Response(BOOTH_PAGE));
  vi.stubGlobal('fetch', fetchPage);
};
const tearDown = () => {
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

const reachLimit = async (action: 'parse_scenario_url' | 'create_scenario') => {
  for (let index = 0; index < 5; index += 1)
    await checkRateLimit({ userId: viewerId(), action, userRole: 'MEMBER' });
};

const openPage = (initialUrl?: string) => {
  render(
    <JotaiProvider>
      <SystemMessage />
      <ImportPageContent
        systems={systems}
        tags={tags}
        initialUrl={initialUrl}
      />
    </JotaiProvider>,
  );
  return userEvent.setup();
};
const urlField = () => screen.getByRole('textbox', { name: /^シナリオURL/ });
const load = () => screen.getByRole('button', { name: '読み込む' });
const reviewForm = () =>
  screen.findByRole('form', { name: '読み込んだ内容を確かめる' });

describe('読み込みの失敗', () => {
  it(
    '通信・応答・読み取りのどれに失敗しても、URL を残して知らせ、もう一度読み込める',
    { meta: { criteria: ['scenarios.import.error.parse-failed'] } },
    () =>
      forEachCase(
        [
          [BOOTH_URL, async () => Promise.reject(new Error('ECONNRESET'))],
          [BOOTH_URL, async () => new Response('', { status: 500 })],
          [BOOTH_URL, async () => new Response('<p>商品がありません</p>')],
          [TALTO_URL, async () => Promise.reject(new Error('ECONNRESET'))],
          [TALTO_URL, async () => new Response('', { status: 500 })],
          [TALTO_URL, async () => new Response('<p>JSON ではない</p>')],
        ] as const,
        async ([url, respond]) => {
          fetchPage.mockImplementationOnce(respond);
          const user = openPage();
          await user.type(urlField(), url);
          await user.click(load());

          await waitFor(() =>
            expect(urlField()).toHaveAccessibleDescription(
              expect.stringContaining(PARSE_FAILED),
            ),
          );
          expect(fetchPage).toHaveBeenCalledOnce();
          expect(urlField()).toHaveValue(url);

          await user.click(load());
          await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
        },
      ),
  );

  it('URL を指定して開いたときも、同じ文言で知らせ、URL を残す', async () => {
    fetchPage.mockRejectedValueOnce(new Error('ECONNRESET'));
    openPage(BOOTH_URL);

    expect(await screen.findByText(PARSE_FAILED)).toBeVisible();
    expect(urlField()).toHaveValue(BOOTH_URL);
    expect(load()).toBeEnabled();
  });
});

describe('登録の失敗', () => {
  const openReview = async () => {
    const user = openPage(BOOTH_URL);
    const form = within(await reviewForm());
    await user.click(form.getByRole('combobox', { name: 'ゲームシステム' }));
    await user.click(
      await screen.findByRole('option', { name: 'クトゥルフ神話TRPG' }),
    );
    await user.click(form.getByRole('radio', { name: '秘匿' }));
    const title = form.getByRole('textbox', { name: 'シナリオ名' });
    await user.type(title, '（改訂版）');
    const submit = () => form.findByRole('button', { name: 'この内容で登録' });
    return { user, title, submit };
  };

  it(
    '保存に失敗すると、入力を保ったまま知らせて、もう一度登録できる',
    { meta: { criteria: ['scenarios.import.error.save-failed'] } },
    async () => {
      vi.mocked(adapter.createScenario).mockResolvedValueOnce(
        err(new Error('connection refused')),
      );
      const { user, title, submit } = await openReview();
      await user.click(await submit());

      expect(
        await screen.findByText('シナリオの作成に失敗しました'),
      ).toBeVisible();
      expect(title).toHaveValue('霧の向こうの灯台（改訂版）');

      await user.click(await submit());
      await waitFor(() =>
        expect(push).toHaveBeenCalledExactlyOnceWith('/scenarios/created'),
      );
    },
  );

  it(
    '読み込みか登録の回数の上限に達していると、時間をおくよう知らせ、数値は出さない',
    { meta: { criteria: ['scenarios.import.error.limit-reached'] } },
    () =>
      forEachCase(['parse', 'create'] as const, async (step) => {
        if (step === 'parse') {
          await reachLimit('parse_scenario_url');
          openPage(BOOTH_URL);
        } else {
          await reachLimit('create_scenario');
          const { user, submit } = await openReview();
          await user.click(await submit());
        }

        const message = await screen.findByText(LIMIT_MESSAGE);
        expect(message).toBeVisible();
        expect(message.textContent).toBe(LIMIT_MESSAGE);
        expect(adapter.createScenario).not.toHaveBeenCalled();
        if (step === 'parse') expect(fetchPage).not.toHaveBeenCalled();
      }),
  );
});
