import { startTransition } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { CompleteSessionDialog } from './CompleteSessionDialog';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../actions', () => ({
  completeSessionAction: vi.fn(async () => ({ success: true, data: null })),
}));

const DIALOG = {
  open: true,
  sessionId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  expectedUpdatedAt: '2026-12-13T00:00:00Z',
  scenarioName: '月の裏側',
  canReview: true,
  scheduleLabel: '12月13日',
};

it('完了したあと詳細の取り直しが続いていても、「あとで」で閉じられる', async () => {
  mockVisibleClientRects();
  const user = userEvent.setup();
  const onOpenChange = vi.fn();
  render(<CompleteSessionDialog {...DIALOG} onOpenChange={onOpenChange} />);
  // 詳細の取り直しのように、完了の保存と同時に進む transition。終わるまで完了の保存も処理中のままになる。
  const refresh = Promise.withResolvers<void>();
  startTransition(() => refresh.promise);

  await user.click(screen.getByRole('button', { name: '完了する' }));
  const result = within(await screen.findByRole('dialog', { name: '完了' }));
  await user.click(result.getByRole('button', { name: 'あとで' }));

  expect(onOpenChange).toHaveBeenCalledWith({ open: false });
  await act(async () => refresh.resolve());
});

it(
  'シナリオが決まっていれば、完了の表示から履歴の詳細のレビューの節へ移れる',
  { meta: { criteria: ['sessions.detail.complete.review-link'] } },
  async () => {
    mockVisibleClientRects();
    const user = userEvent.setup();
    const complete = async (canReview: boolean) => {
      const { unmount } = render(
        <CompleteSessionDialog
          {...DIALOG}
          canReview={canReview}
          onOpenChange={vi.fn()}
        />,
      );
      await user.click(screen.getByRole('button', { name: '完了する' }));
      const result = within(
        await screen.findByRole('dialog', { name: '完了' }),
      );
      return { result, unmount };
    };

    const { result, unmount } = await complete(true);
    expect(
      result.getByRole('link', { name: 'レビューを書く' }),
    ).toHaveAttribute(
      'href',
      `/sessions/history/${DIALOG.sessionId}#session-review`,
    );
    expect(result.getByRole('button', { name: 'あとで' })).toBeVisible();
    unmount();

    const { result: withoutScenario } = await complete(false);
    expect(withoutScenario.queryByRole('link')).toBeNull();
    expect(withoutScenario.queryByText(/レビュー/)).toBeNull();
  },
);
