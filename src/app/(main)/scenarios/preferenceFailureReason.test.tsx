import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ScenarioFavoriteButton } from './_components/ScenarioFavoriteButton';
import { ScenarioDetailActions } from './[id]/_components/ScenarioDetailPanel/ScenarioDetailActions';
import {
  setFavoriteForCurrentUserAction,
  togglePlayedForCurrentUserAction,
} from './[id]/actions';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err } from '@/types/result';

import type { ReactNode } from 'react';

const { getCurrentUserId } = vi.hoisted(() => ({ getCurrentUserId: vi.fn() }));
// 部品と本物の Action をつなぎ、利用者の確認だけを失敗させる
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('@/context', () => ({ useAuth: () => ({ isAuthenticated: true }) }));

const scenarioId = 'scenario-seaside';
const actions = (
  <ScenarioDetailActions
    scenarioId={scenarioId}
    isLoggedIn
    isFavorite={false}
    isPlayed={false}
    onSetFavorite={(isFavorite) =>
      setFavoriteForCurrentUserAction(scenarioId, isFavorite)
    }
    onTogglePlayed={() => togglePlayedForCurrentUserAction(scenarioId)}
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
  { reason: 'unauthenticated', message: 'ログインが必要です' },
  {
    reason: 'unavailable',
    message: '利用者を確認できませんでした。時間をおいて再度お試しください',
  },
];

describe('お気に入りとプレイ済みを保存できない理由', () => {
  beforeEach(() => vi.resetAllMocks());

  it(
    '利用者を確認できずに失敗したら、保存できなかったことに続けて理由を出し、押す前の表示に戻す',
    { meta: { criteria: ['scenarios.detail.error.preference-reason'] } },
    async () => {
      const QueryWrapper = createQueryTestWrapper({
        queryClient: createTestQueryClient(),
      });
      for (const failure of failures) {
        getCurrentUserId.mockResolvedValue(err(failure));
        for (const { place, button, ui, summary } of operations) {
          render(
            <QueryWrapper>
              <JotaiProvider>
                <SystemMessage />
                {ui}
              </JotaiProvider>
            </QueryWrapper>,
          );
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
});
