import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { scenarios } from './ScenarioListPanel/fixtures';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  cardNames,
  setupScenarioBrowse,
} from '@/__tests__/helpers/scenarioBrowse';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios/01K00000000000000000000SEA',
  useRouter: () => ({ refresh: vi.fn() }),
}));

beforeEach(() => {
  mockVisibleClientRects();
  useAuth.mockReturnValue({
    user: { userId: 'viewer' },
    isAuthenticated: true,
    isNewUser: false,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const rowNames = () =>
  scenarios
    .map(({ name }) => name)
    .filter((name) => screen.queryByRole('link', { name: new RegExp(name) }));
const chipNames = () =>
  within(screen.getByRole('list', { name: '適用中の条件' }))
    .getAllByRole('button')
    .map(({ textContent }) => textContent);
const filterTrigger = () => screen.getByRole('button', { name: /^絞り込み/ });

describe('縮めた一覧の条件のチップ', () => {
  it(
    '適用中の条件をすべてチップで出し、押すとその条件だけを外して検索し直す',
    { meta: { criteria: ['scenarios.browse.two-pane.chips'] } },
    async () => {
      const conditions = {
        systems: 'emo',
        tags: 'horror',
        minPlayer: '2',
        maxPlayer: '4',
        minPlaytime: '3',
        maxPlaytime: '6',
        author: '山田',
        is: 'fav',
        notSystems: 'coc7',
        notTags: 'youth',
        notIs: 'played',
        notAuthor: '鈴木',
        notQ: '霧',
      };
      const chips: { label: string; keys: (keyof typeof conditions)[] }[] = [
        { label: 'エモクロアTRPG', keys: ['systems'] },
        { label: 'ホラー', keys: ['tags'] },
        { label: '2〜4人', keys: ['minPlayer', 'maxPlayer'] },
        { label: '3〜6時間', keys: ['minPlaytime', 'maxPlaytime'] },
        { label: '作者：山田', keys: ['author'] },
        { label: 'お気に入り', keys: ['is'] },
        { label: 'クトゥルフ神話TRPGを除く', keys: ['notSystems'] },
        { label: '青春を除く', keys: ['notTags'] },
        { label: 'プレイ済み以外', keys: ['notIs'] },
        { label: '作者『鈴木』以外', keys: ['notAuthor'] },
        { label: '『霧』を含まない', keys: ['notQ'] },
      ];
      const { user, requests } = setupScenarioBrowse({
        isDetailOpen: true,
        searchParams: `?${new URLSearchParams(conditions)}`,
        // 外した条件の数だけ、出るシナリオが増える
        select: (query) =>
          scenarios.slice(
            0,
            1 + Object.keys(conditions).filter((key) => !query.has(key)).length,
          ),
      });
      await waitFor(() => expect(rowNames()).toHaveLength(1));
      expect(chipNames()).toEqual(chips.map(({ label }) => label));

      const remaining: Record<string, string> = { ...conditions };
      for (const [index, { label, keys }] of chips.entries()) {
        await user.click(
          screen.getByRole('button', { name: `条件「${label}」を外す` }),
        );
        for (const key of keys) delete remaining[key];
        await waitFor(() =>
          expect(
            Object.fromEntries(new URLSearchParams(requests().at(-1))),
          ).toEqual(remaining),
        );
        if (index === 0) {
          await waitFor(() => expect(rowNames()).toHaveLength(2));
        }
        if (index < chips.length - 1) {
          await waitFor(() =>
            expect(chipNames()).toEqual(
              chips.slice(index + 1).map((chip) => chip.label),
            ),
          );
        }
      }
      await waitFor(() => expect(rowNames()).toHaveLength(scenarios.length));
      expect(screen.getByText('条件なし')).toBeVisible();
    },
  );
});

describe('縮めた一覧の絞り込みのダイアログ', () => {
  it(
    '選んだ条件は「この条件で表示」を押すまで結果に反映せず、押さずに閉じると元に戻す',
    { meta: { criteria: ['scenarios.browse.two-pane.filter-dialog-draft'] } },
    async () => {
      const { user, requests, onUrlUpdate, lastUrl } = setupScenarioBrowse({
        isDetailOpen: true,
        searchParams: '?tags=horror',
        select: (query) => scenarios.slice(0, query.has('systems') ? 1 : 3),
      });
      await waitFor(() => expect(rowNames()).toHaveLength(3));
      const open = async () => {
        await user.click(filterTrigger());
        return within(await screen.findByRole('dialog', { name: '絞り込み' }));
      };
      const emoklore = /^エモクロアTRPG（/;

      const closed = await open();
      await user.click(closed.getByRole('checkbox', { name: emoklore }));
      await user.click(closed.getByRole('checkbox', { name: /^ホラー（/ }));
      expect(
        closed.getByRole('checkbox', { name: emoklore }),
      ).toHaveAccessibleName('エモクロアTRPG（含む）');
      await user.click(
        closed.getByRole('button', { name: '絞り込みを閉じる' }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: '絞り込み' }),
        ).not.toBeInTheDocument(),
      );

      const reopened = await open();
      expect(
        reopened.getByRole('checkbox', { name: emoklore }),
      ).toHaveAccessibleName('エモクロアTRPG（指定なし）');
      expect(
        reopened.getByRole('checkbox', { name: /^ホラー（/ }),
      ).toHaveAccessibleName('ホラー（含む）');
      await user.click(reopened.getByRole('checkbox', { name: emoklore }));
      expect(requests()).toEqual(['tags=horror']);
      expect(onUrlUpdate).not.toHaveBeenCalled();
      expect(rowNames()).toHaveLength(3);

      await user.click(
        reopened.getByRole('button', { name: 'この条件で表示' }),
      );
      await waitFor(() => expect(rowNames()).toHaveLength(1));
      expect(requests().at(-1)).toBe('systems=emo&tags=horror');
      await waitFor(() => expect(lastUrl()?.get('systems')).toBe('emo'));
    },
  );
});

describe('ダイアログのフォーカス', () => {
  const dialogs = {
    sheet: { isDetailOpen: false, trigger: /^絞り込み/, name: '絞り込み' },
    help: {
      isDetailOpen: false,
      trigger: '検索の書き方',
      name: '検索の書き方',
    },
    compact: { isDetailOpen: true, trigger: /^絞り込み/, name: '絞り込み' },
  };
  const openDialog = async ({
    isDetailOpen,
    trigger: triggerName,
    name,
  }: (typeof dialogs)[keyof typeof dialogs]) => {
    const { user, unmount } = setupScenarioBrowse({ isDetailOpen });
    await waitFor(() =>
      expect(isDetailOpen ? rowNames() : cardNames()).not.toEqual([]),
    );
    const trigger = screen.getByRole('button', { name: triggerName });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name });
    return { user, unmount, trigger, dialog };
  };

  it(
    '絞り込みのシートと「検索の書き方」を開くと、閉じるボタンにフォーカスが移る',
    { meta: { criteria: ['scenarios.browse.a11y.dialog-initial-focus'] } },
    async () => {
      for (const target of [dialogs.sheet, dialogs.help]) {
        const { unmount, dialog } = await openDialog(target);
        await waitFor(() =>
          expect(
            within(dialog).getByRole('button', { name: '閉じる' }),
          ).toHaveFocus(),
        );
        unmount();
      }
    },
  );

  it(
    '絞り込みのシート・縮めた一覧の絞り込み・「検索の書き方」を Esc で閉じると、開いたボタンにフォーカスが戻る',
    {
      meta: {
        criteria: ['scenarios.browse.a11y.dialog-escape-returns-focus'],
      },
    },
    async () => {
      for (const target of [dialogs.sheet, dialogs.compact, dialogs.help]) {
        const { user, unmount, trigger, dialog } = await openDialog(target);
        await waitFor(() =>
          expect(dialog).toContainElement(
            document.activeElement as HTMLElement | null,
          ),
        );
        await user.keyboard('{Escape}');
        await waitFor(() =>
          expect(
            screen.queryByRole('dialog', { name: target.name }),
          ).not.toBeInTheDocument(),
        );
        await waitFor(() => expect(trigger).toHaveFocus());
        unmount();
      }
    },
  );
});
