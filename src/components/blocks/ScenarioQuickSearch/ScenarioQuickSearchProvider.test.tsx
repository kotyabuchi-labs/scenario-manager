import { useRef } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { quickSearchRows } from '../../../../.storybook/mocks/scenarioQuickSearch';
import { ScenarioQuickSearchProvider } from './ScenarioQuickSearchProvider';
import { useScenarioQuickSearchDialog } from './scenarioQuickSearchContext';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { Modal } from '@/components/elements/modal';
import { makeQueryClient } from '@/lib/queryClient';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const Page = () => {
  const open = useScenarioQuickSearchDialog();
  const returnRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <input aria-label="メモ" />
      <button type="button" onClick={() => open(returnRef)}>
        開く
      </button>
      <button type="button" ref={returnRef}>
        戻り先
      </button>
    </>
  );
};

const setup = () => {
  render(
    <QueryClientProvider client={makeQueryClient({ retry: false })}>
      <ScenarioQuickSearchProvider>
        <Page />
      </ScenarioQuickSearchProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup({ pointerEventsCheck: 0 });
};

const findDialog = () =>
  screen.findByRole('dialog', { name: 'シナリオを検索' });
const queryDialog = () =>
  screen.queryByRole('dialog', { name: 'シナリオを検索' });
const searchInput = () => screen.getByRole('combobox', { name: 'シナリオ名' });

beforeEach(() => {
  mockVisibleClientRects();
  vi.stubGlobal('fetch', async () =>
    Response.json({ scenarios: quickSearchRows.slice(0, 1), totalCount: 1 }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  push.mockReset();
});

describe('ScenarioQuickSearchProvider', () => {
  it(
    '入力欄にフォーカスが無いときに Ctrl+K か ⌘K を押すと開く',
    { meta: { criteria: ['scenarios.quick-search.open.shortcut#page'] } },
    async () => {
      const user = setup();
      for (const keys of ['{Control>}k{/Control}', '{Meta>}k{/Meta}']) {
        await user.keyboard(keys);
        expect(await findDialog()).toBeVisible();
        await user.keyboard('{Escape}');
        await waitFor(() => expect(queryDialog()).toBeNull());
      }
    },
  );

  it(
    '入力している途中で押しても開き、入力した内容は変わらない',
    { meta: { criteria: ['scenarios.quick-search.open.shortcut#input'] } },
    async () => {
      const user = setup();
      const memo = screen.getByRole('textbox', { name: 'メモ' });
      await user.type(memo, '書きかけ');
      // ブラウザの Ctrl+K（検索欄への移動や行末までの削除）を止める
      expect(fireEvent.keyDown(memo, { key: 'k', ctrlKey: true })).toBe(false);
      expect(await findDialog()).toBeVisible();
      expect(memo).toHaveValue('書きかけ');
    },
  );

  it('変換中の Ctrl+K と、ほかのキーを足したものでは開かない', () => {
    setup();
    for (const init of [
      { ctrlKey: true, isComposing: true },
      { ctrlKey: true, shiftKey: true },
      { ctrlKey: true, altKey: true },
      {},
    ]) {
      expect(fireEvent.keyDown(document.body, { key: 'k', ...init })).toBe(
        true,
      );
    }
    expect(queryDialog()).toBeNull();
  });

  it(
    'ほかのダイアログが開いているときに押しても、開かずにそのまま残る',
    {
      meta: { criteria: ['scenarios.quick-search.open.shortcut-over-dialog'] },
    },
    async () => {
      const user = setup();
      render(
        <Modal open onOpenChange={() => undefined} title="編集中">
          本文
        </Modal>,
      );
      const other = await screen.findByRole('dialog', { name: '編集中' });
      await user.keyboard('{Control>}k{/Control}{Meta>}k{/Meta}');
      expect(queryDialog()).toBeNull();
      expect(other).toBeVisible();
    },
  );

  it(
    '閉じるボタン・Escape・ダイアログの外のどれでも閉じ、画面は移らない',
    { meta: { criteria: ['scenarios.quick-search.open.close'] } },
    async () => {
      const user = setup();
      for (const close of [
        () => user.click(screen.getByRole('button', { name: '閉じる' })),
        () => user.keyboard('{Escape}'),
        () => {
          const outside = document.querySelector(
            '[data-scope="dialog"][data-part="backdrop"]',
          );
          if (outside === null)
            throw new Error('ダイアログの幕が見つかりません');
          return user.click(outside);
        },
      ]) {
        await user.click(screen.getByRole('button', { name: '開く' }));
        await findDialog();
        // Ark は開いた直後の次のタスクで外側の操作の監視を始めるため、少し待つ
        await new Promise((resolve) => setTimeout(resolve, 50));
        await close();
        await waitFor(() => expect(queryDialog()).toBeNull());
      }
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByRole('textbox', { name: 'メモ' })).toBeVisible();
    },
  );

  it(
    '検索したあとに閉じてもう一度開くと、入力欄は空で結果も無い',
    { meta: { criteria: ['scenarios.quick-search.open.reset'] } },
    async () => {
      const user = setup();
      await user.keyboard('{Control>}k{/Control}');
      await findDialog();
      await user.type(searchInput(), '深海');
      await screen.findByRole('option');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(queryDialog()).toBeNull());

      await user.keyboard('{Control>}k{/Control}');
      await findDialog();
      expect(searchInput()).toHaveValue('');
      expect(screen.queryByRole('option')).toBeNull();
    },
  );

  it(
    '結果を押すと、閉じてから詳細へ移る',
    { meta: { criteria: ['scenarios.quick-search.result.open-detail'] } },
    async () => {
      const user = setup();
      await user.keyboard('{Control>}k{/Control}');
      await findDialog();
      await user.type(searchInput(), '深海');
      await user.click(await screen.findByRole('option'));
      await waitFor(() => expect(queryDialog()).toBeNull());
      expect(push).toHaveBeenCalledExactlyOnceWith(
        `/scenarios/${quickSearchRows[0]?.scenarioId}`,
      );
    },
  );

  it(
    '開くと入力欄にフォーカスが移る',
    { meta: { criteria: ['scenarios.quick-search.a11y.initial-focus'] } },
    async () => {
      const user = setup();
      await user.click(screen.getByRole('button', { name: '開く' }));
      await findDialog();
      await waitFor(() => expect(searchInput()).toHaveFocus());
    },
  );

  it('閉じると、キーで開いたときは元の場所へ、渡された戻り先があればそこへフォーカスを戻す', async () => {
    const user = setup();
    const memo = screen.getByRole('textbox', { name: 'メモ' });
    // 戻り先を渡して開いたあとにキーで開いても、前の戻り先を使わない
    for (const [open, target] of [
      [
        () => user.click(screen.getByRole('button', { name: '開く' })),
        screen.getByRole('button', { name: '戻り先' }),
      ],
      [
        async () => {
          await user.click(memo);
          await user.keyboard('{Control>}k{/Control}');
        },
        memo,
      ],
    ] as const) {
      await open();
      await findDialog();
      await waitFor(() => expect(searchInput()).toHaveFocus());
      await user.keyboard('{Escape}');
      await waitFor(() => expect(target).toHaveFocus());
      await waitFor(() => expect(queryDialog()).toBeNull());
    }
  });
});
