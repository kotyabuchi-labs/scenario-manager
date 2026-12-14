// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMySession } from '../../../__mocks__/sessionMocks';
import { HistoryBrowse } from './HistoryBrowse';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { HistoryOverview } from '../../../interface';

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname,
}));

const overview = {
  year: 2026,
  summary: {
    sessionCount: 2,
    keeperCount: 1,
    playMinutes: 240,
    companionCount: 3,
  },
  facets: {
    roles: { keeper: 1, player: 1, spectator: 0 },
    statuses: { completed: 2, cancelled: 0 },
    systems: [{ systemId: 'coc7', name: 'クトゥルフ神話TRPG', count: 2 }],
  },
} satisfies HistoryOverview;

const setup = (isWide: boolean, isDetailOpen = false, isListVisible = true) => {
  usePathname.mockReturnValue(
    isDetailOpen ? '/sessions/history/harbor' : '/sessions/history',
  );
  const fetcher = vi.fn<typeof fetch>(async (input) => {
    const { pathname, searchParams } = new URL(
      String(input),
      'http://localhost',
    );
    if (pathname === '/api/sessions/history/overview') {
      return Response.json(overview);
    }
    if (pathname === '/api/sessions/upcoming') {
      return Response.json({ sessions: [], totalCount: 0, recruitingCount: 0 });
    }
    if (pathname === '/api/sessions/history') {
      const keeper = createMySession({
        gameSessionId: 'harbor',
        sessionName: '港町のセッション',
        sessionPhase: 'COMPLETED',
      });
      const player = createMySession({
        gameSessionId: 'library',
        sessionPhase: 'COMPLETED',
        myRole: 'PLAYER',
      });
      const sessions = searchParams.has('roles') ? [keeper] : [keeper, player];
      return Response.json({ sessions, totalCount: sessions.length });
    }
    throw new Error(`想定外の取得先: ${pathname}`);
  });
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  render(
    <TwoPaneStateContext.Provider
      value={{
        isDetailOpen,
        isListVisible,
        openedInApp: false,
        isWide,
      }}
    >
      <HistoryBrowse viewerId="viewer" fetcher={fetcher} />
    </TwoPaneStateContext.Provider>,
    {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        onUrlUpdate,
      }),
    },
  );
  return { fetcher, onUrlUpdate };
};

afterEach(cleanup);

describe('HistoryBrowse', { timeout: 15_000 }, () => {
  it('詳細を開いているときは日付で区切った縮めた一覧と絞り込みを表示する', async () => {
    const user = userEvent.setup();
    setup(true, true);

    const nav = screen.getByRole('navigation', { name: '過去のセッション' });
    expect(
      await within(nav).findByRole('link', { name: /港町のセッション/ }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(nav).getByRole('heading', { level: 3, name: '開催日未定' }),
    ).toBeVisible();
    expect(screen.queryByText('今年遊んだセッション')).not.toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: '絞り込み' }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      await within(dialog).findByRole('checkbox', { name: /^GM\s*1件$/ }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole('button', { name: '2件を表示' }),
    ).toBeVisible();
  });

  it('詳細で一覧が隠れているときは縮めた一覧を表示せず、データも取得しない', () => {
    const { fetcher } = setup(false, true, false);

    expect(
      screen.queryByRole('navigation', { name: '過去のセッション' }),
    ).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('広い画面では左の列に件数つきの条件を表示する', async () => {
    const { fetcher } = setup(true);

    const panel = screen.getByRole('region', { name: '表示の切り替え' });
    expect(
      within(panel).getByRole('link', { name: '過去のセッション' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      await within(panel).findByRole('checkbox', { name: /^GM\s*1件$/ }),
    ).toBeVisible();
    expect(await screen.findByText('今年遊んだセッション')).toBeVisible();
    expect(
      fetcher.mock.calls.filter(
        ([url]) => url === '/api/sessions/history/overview',
      ),
    ).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: '絞り込み' }),
    ).not.toBeInTheDocument();
  });

  it('狭い画面では絞り込みをシートで開き、役割の URL と件数を更新する', async () => {
    const user = userEvent.setup();
    const { fetcher, onUrlUpdate } = setup(false);
    expect(
      screen.queryByRole('region', { name: '表示の切り替え' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '絞り込み' }));
    const dialog = await screen.findByRole('dialog', { name: '絞り込み' });
    expect(
      await within(dialog).findByRole('button', { name: '2件を表示' }),
    ).toBeVisible();

    const keeper = await within(dialog).findByRole('checkbox', {
      name: /^GM\s*1件$/,
    });
    expect(keeper).not.toBeChecked();
    await user.click(keeper);
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce());
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('roles')).toBe(
      'keeper',
    );
    expect(keeper).toBeChecked();
    expect(
      await within(dialog).findByRole('button', { name: '1件を表示' }),
    ).toBeVisible();
    expect(
      fetcher.mock.calls.filter(([url]) =>
        String(url).startsWith('/api/sessions/history?'),
      ),
    ).toHaveLength(2);
  });
});
