// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSessionAction } from '../actions';
import { SessionFormContainer } from './SessionFormContainer';

import {
  cardNames,
  createSession,
  setupSessionsBrowse,
} from '@/__tests__/helpers/sessionsBrowse';
import { getQueryClient } from '@/lib/queryClient';
import { ok } from '@/types/result';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('../actions', () => ({
  createSessionAction: vi.fn(),
  searchScenariosForSessionAction: vi.fn(),
}));
vi.mock('../../memberSearch/actions');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const UNSCHEDULED = '日程調整・募集中';

// アプリの中を移るあいだは、取得した一覧がこの QueryClient に残る
beforeEach(() => getQueryClient().clear());
afterEach(() => {
  cleanup();
  getQueryClient().clear();
});

vi.setConfig({ testTimeout: 15_000 });

describe('SessionFormContainer', () => {
  it(
    '一覧を見たあとに作成して一覧へ戻ると、作成したセッションがカードに出る',
    { meta: { criteria: ['sessions.list.sync.after-create'] } },
    async () => {
      const user = userEvent.setup();
      const queryClient = getQueryClient();
      const existing = createSession('前からあるセッション');
      const created = createSession('霧の館への招待');
      vi.mocked(createSessionAction).mockResolvedValue(ok(undefined));

      setupSessionsBrowse({ queryClient, sessions: [existing] });
      await screen.findByText(existing.sessionName);
      expect(cardNames(UNSCHEDULED)).toEqual([existing.sessionName]);
      cleanup();

      render(
        <SessionFormContainer
          ownTemplates={[]}
          systems={[]}
          currentUserId="viewer"
          creatorName="はるか"
        />,
      );
      await user.type(
        screen.getByRole('textbox', { name: 'セッション名' }),
        created.sessionName,
      );
      await user.type(
        screen.getByRole('textbox', { name: '募集文' }),
        '一緒に館を探索しましょう',
      );
      await user.click(
        screen.getByRole('button', { name: /セッションを作成/ }),
      );
      await waitFor(() =>
        expect(push).toHaveBeenCalledWith(
          expect.stringMatching(/^\/sessions\/[0-9A-Z]{26}$/),
        ),
      );
      expect(createSessionAction).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ sessionName: created.sessionName }),
      );
      cleanup();

      setupSessionsBrowse({ queryClient, sessions: [existing, created] });
      await waitFor(() =>
        expect(cardNames(UNSCHEDULED)).toEqual([
          existing.sessionName,
          created.sessionName,
        ]),
      );
    },
  );
});
