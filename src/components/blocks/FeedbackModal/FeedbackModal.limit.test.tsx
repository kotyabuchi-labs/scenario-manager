import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ulid } from 'ulid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFeedbackAction } from './actions';
import { FeedbackModal } from './FeedbackModal';

import { isCountRequest, seedFeedbackDb } from '@/__tests__/helpers/feedbackDb';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { FeedbackCategories } from '@/db/enum';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock(
  '@/lib/supabase/server',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer,
);

const DAILY_LIMIT = 10;
const VIEWER = {
  userId: '01KFVSER000000000000000001',
  role: 'MEMBER' as const,
  nickname: '閲覧者',
};

/** ダイアログを使わずに投稿する（別のタブで送ったときと同じ） */
const postElsewhere = (title: string) =>
  createFeedbackAction(
    {
      category: FeedbackCategories.BUG.value,
      title,
      description: '本文',
      pageUrl: 'https://example.com/',
      browserInfo: 'テストブラウザー',
    },
    ulid(),
  );

const openDialog = async () => {
  render(<FeedbackModal open onOpenChange={vi.fn()} />);
  const dialog = within(
    await screen.findByRole('dialog', { name: 'フィードバックを送る' }),
  );
  return {
    dialog,
    title: await dialog.findByRole('textbox', { name: /^タイトル/ }),
    description: dialog.getByRole('textbox', { name: /^詳細/ }),
  };
};

describe('ダイアログを開いたあとの投稿の上限', () => {
  beforeEach(() => {
    // 途中で日付が変わると上限が戻るので、日時を固定する
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 24, 3) });
    mockVisibleClientRects();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it(
    '開いたあとに上限に達すると、入力を保ったまま理由を表示する',
    { meta: { criteria: ['feedback.error.post-limit-submit-until'] } },
    async () => {
      seedFeedbackDb({ posts: [], viewer: VIEWER });
      const user = userEvent.setup();
      const { dialog, title, description } = await openDialog();
      await user.type(title, '11件目の題名');
      await user.type(description, '11件目の本文');
      for (let index = 1; index <= DAILY_LIMIT; index += 1) {
        expect((await postElsewhere(`${index}件目`)).success).toBe(true);
      }

      await user.click(dialog.getByRole('button', { name: /^送信/ }));

      expect(
        await dialog.findByText(
          'フィードバックを送れるのは1日10件までです。明日また送れます。',
        ),
      ).toBeVisible();
      expect(title).toHaveValue('11件目の題名');
      expect(description).toHaveValue('11件目の本文');
      expect(title).toBeVisible();
    },
  );

  it('開くときに件数を確かめられなくても、フォームを出す', async () => {
    seedFeedbackDb({
      posts: [],
      viewer: VIEWER,
      respond: (request) =>
        isCountRequest(request)
          ? new Response(null, { status: 500 })
          : undefined,
    });

    const { title } = await openDialog();

    expect(title).toBeVisible();
  });
});
