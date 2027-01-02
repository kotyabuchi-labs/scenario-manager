import {
  act,
  cleanup,
  render as renderComponent,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { scenarioListKeys } from '../../../listQuery';
import { DEFAULT_FILTER } from '../../../searchParams';
import { ScenarioDetailActions } from './ScenarioDetailActions';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

const listKey = scenarioListKeys.list('viewer', DEFAULT_FILTER, 'newest');
const render = (ui: Parameters<typeof renderComponent>[0]) => {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(listKey, { pages: [], pageParams: [] });
  const QueryWrapper = createQueryTestWrapper({ queryClient });
  return {
    ...renderComponent(ui, {
      wrapper: ({ children }) => (
        <QueryWrapper>
          <JotaiProvider>
            <SystemMessage />
            {children}
          </JotaiProvider>
        </QueryWrapper>
      ),
    }),
    queryClient,
  };
};

const defaultProps = {
  scenarioId: '01K0000000000000000000SCN1',
  isLoggedIn: true,
  canEdit: false,
  isFavorite: false,
  isPlayed: false,
  onSetFavorite: async () => ok(undefined),
  onSetPlayed: async () => ok(undefined),
};

const preferences = [
  {
    name: 'お気に入り',
    valueProp: 'isFavorite',
    toggleProp: 'onSetFavorite',
    loginMessage: 'お気に入りに追加するにはログインが必要です。',
    errorMessage: 'お気に入りを保存できませんでした',
  },
  {
    name: 'プレイ済み',
    valueProp: 'isPlayed',
    toggleProp: 'onSetPlayed',
    loginMessage: 'プレイ済みにするにはログインが必要です。',
    errorMessage: 'プレイ済みを保存できませんでした',
  },
] as const;

describe('ScenarioDetailActions', () => {
  it.each(
    preferences,
  )('$nameの保存に失敗すると押下状態を戻して理由を表示する', async ({
    name,
    valueProp,
    toggleProp,
    errorMessage,
  }) => {
    const request = Promise.withResolvers<Result<void, SaveFailure>>();
    const user = userEvent.setup();
    const props = {
      ...defaultProps,
      [valueProp]: true,
      [toggleProp]: () => request.promise,
    };
    const { queryClient } = render(<ScenarioDetailActions {...props} />);

    await user.click(screen.getByRole('button', { name, pressed: true }));
    expect(
      screen.getByRole('button', { name, pressed: false }),
    ).toHaveAttribute('aria-disabled', 'true');
    await act(async () => {
      request.resolve(err({ message: '内部の失敗' }));
    });

    expect(screen.getByRole('button', { name, pressed: true })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText(errorMessage)).toBeVisible();
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(false);
  });

  it(
    '応答が途切れると、押した状態のまま裏で同じ状態を送り直し、成功なら何も知らせない',
    { meta: { criteria: ['scenarios.detail.error.preference-answer-lost'] } },
    async () => {
      for (const { name, valueProp, toggleProp } of preferences) {
        const retry = Promise.withResolvers<Result<void, SaveFailure>>();
        const save = vi
          .fn<(nextValue: boolean) => Promise<Result<void, SaveFailure>>>()
          .mockRejectedValueOnce(new TypeError('Failed to fetch'))
          .mockReturnValueOnce(retry.promise);
        const user = userEvent.setup();
        render(
          <ScenarioDetailActions
            {...defaultProps}
            {...{ [valueProp]: false, [toggleProp]: save }}
          />,
        );

        await user.click(screen.getByRole('button', { name, pressed: false }));

        await waitFor(() => expect(save.mock.calls).toEqual([[true], [true]]));
        const button = screen.getByRole('button', { name, pressed: true });
        expect(button).toHaveAttribute('aria-disabled', 'true');
        await act(async () => retry.resolve(ok(undefined)));
        await waitFor(() =>
          expect(button).toHaveAttribute('aria-disabled', 'false'),
        );
        expect(screen.queryByText(/できませんでした/)).toBeNull();
        cleanup();
      }
    },
  );

  it(
    '送り直しても応答を受け取れないと、押す前に戻し、保存できたか確認できなかったことを出す',
    { meta: { criteria: ['scenarios.detail.error.preference-no-answer'] } },
    async () => {
      for (const { name, valueProp, toggleProp } of preferences) {
        const user = userEvent.setup();
        render(
          <ScenarioDetailActions
            {...defaultProps}
            {...{
              [valueProp]: false,
              [toggleProp]: () =>
                Promise.reject(new TypeError('Failed to fetch')),
            }}
          />,
        );

        await user.click(screen.getByRole('button', { name, pressed: false }));

        expect(
          await screen.findByText(
            `サーバーに接続できず、${name}を保存できたか確認できませんでした`,
          ),
        ).toBeVisible();
        expect(
          await screen.findByRole('button', { name, pressed: false }),
        ).toBeVisible();
        cleanup();
      }
    },
  );
});
