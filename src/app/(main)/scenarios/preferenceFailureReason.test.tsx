import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ScenarioFavoriteButton } from './_components/ScenarioFavoriteButton';
import { ScenarioDetailActions } from './[id]/_components/ScenarioDetailPanel/ScenarioDetailActions';
import {
  setFavoriteForCurrentUserAction,
  setPlayedForCurrentUserAction,
} from './[id]/actions';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err } from '@/types/result';

import type { ReactNode } from 'react';
import type * as CurrentUser from '@/lib/currentUser';

const { getCurrentUserId } = vi.hoisted(() => ({ getCurrentUserId: vi.fn() }));
// 部品と本物の Action をつなぎ、利用者の確認だけを失敗させる
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof CurrentUser>()),
  getCurrentUserId,
}));
vi.mock('@/context', () => ({ useAuth: () => ({ isAuthenticated: true }) }));

const scenarioId = '01K00000000000000000000SEA';
const actions = (
  <ScenarioDetailActions
    scenarioId={scenarioId}
    isLoggedIn
    canEdit={false}
    isFavorite={false}
    isPlayed={false}
    onSetFavorite={(isFavorite) =>
      setFavoriteForCurrentUserAction(scenarioId, isFavorite)
    }
    onSetPlayed={(isPlayed) =>
      setPlayedForCurrentUserAction(scenarioId, isPlayed)
    }
  />
);

const operations: {
  place: string;
  button: string;
  ui: ReactNode;
  summary: string;
}[] = [
  {
    place: '詳細のお気に入り',
    button: 'お気に入り',
    ui: actions,
    summary: 'お気に入りを保存できませんでした',
  },
  {
    place: '一覧のお気に入り',
    button: '「海辺の約束」をお気に入り',
    ui: (
      <ScenarioFavoriteButton
        scenarioId={scenarioId}
        name="海辺の約束"
        isFavorite={false}
      />
    ),
    summary: 'お気に入りを保存できませんでした',
  },
  {
    place: '詳細のプレイ済み',
    button: 'プレイ済み',
    ui: actions,
    summary: 'プレイ済みを保存できませんでした',
  },
];

const failures = [
  {
    reason: 'unavailable',
    message: '利用者を確認できませんでした',
  },
];

const renderOperation = (ui: ReactNode) => {
  const QueryWrapper = createQueryTestWrapper({
    queryClient: createTestQueryClient(),
  });
  render(
    <QueryWrapper>
      <JotaiProvider>
        <SystemMessage />
        <AuthPromptProvider>{ui}</AuthPromptProvider>
      </JotaiProvider>
    </QueryWrapper>,
  );
};

describe('お気に入りとプレイ済みを保存できない理由', () => {
  beforeEach(() => vi.resetAllMocks());

  it(
    '利用者を確認できずに失敗したら、保存できなかったことに続けて理由を出し、押す前の表示に戻す',
    { meta: { criteria: ['scenarios.detail.error.preference-unconfirmed'] } },
    async () => {
      for (const failure of failures) {
        getCurrentUserId.mockResolvedValue(err(failure));
        for (const { place, button, ui, summary } of operations) {
          renderOperation(ui);
          await userEvent.click(screen.getByRole('button', { name: button }));

          expect(
            await screen.findByText(`${summary}。${failure.message}`),
            place,
          ).toBeVisible();
          expect(
            await screen.findByRole('button', { name: button, pressed: false }),
          ).toHaveAttribute('aria-disabled', 'false');
          cleanup();
        }
      }
    },
  );

  it(
    'ログインが切れていたら、上部の知らせの代わりに、できなかったことを添えたログインの案内を開き、押す前の表示に戻す',
    { meta: { criteria: ['common.login-expired.action-prompt#preference'] } },
    async () => {
      for (const { place, button, ui, summary } of operations) {
        const response = Promise.withResolvers<unknown>();
        getCurrentUserId.mockReturnValueOnce(response.promise);
        renderOperation(ui);
        const toggle = screen.getByRole('button', { name: button });
        await userEvent.click(toggle);
        expect(toggle, place).toHaveAttribute('aria-pressed', 'true');
        response.resolve(
          err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
        );

        expect(await screen.findByRole('dialog'), place).toHaveTextContent(
          `ログインが切れたため、${summary}。ログインしてから、もう一度お試しください。`,
        );
        expect(screen.queryByText(/ログインが必要です/), place).toBeNull();
        await waitFor(() =>
          expect(toggle, place).toHaveAttribute('aria-pressed', 'false'),
        );
        expect(toggle, place).toHaveAttribute('aria-disabled', 'false');
        cleanup();
      }
    },
  );
});
