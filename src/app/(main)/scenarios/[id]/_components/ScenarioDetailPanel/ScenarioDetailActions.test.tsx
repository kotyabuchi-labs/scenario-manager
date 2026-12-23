import { act, render as renderComponent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { scenarioListKeys } from '../../../listQuery';
import { DEFAULT_FILTER } from '../../../searchParams';
import { ScenarioDetailActions } from './ScenarioDetailActions';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { AuthPromptContext } from '@/components/blocks/AuthPrompt/authPromptContext';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { ok, type Result } from '@/types/result';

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
  scenarioId: 'scn_01',
  isLoggedIn: true,
  isFavorite: false,
  isPlayed: false,
  onSetFavorite: async () => ok(undefined),
  onTogglePlayed: async () => ok(undefined),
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
    toggleProp: 'onTogglePlayed',
    loginMessage: 'プレイ済みにするにはログインが必要です。',
    errorMessage: 'プレイ済みを保存できませんでした',
  },
] as const;

describe('ScenarioDetailActions', () => {
  it.each(preferences)('$nameの押下状態を先に反映して重複操作を防ぐ', async ({
    name,
    valueProp,
    toggleProp,
  }) => {
    const request = Promise.withResolvers<Result<void, SaveFailure>>();
    const onToggle = vi.fn(() => request.promise);
    const props = { ...defaultProps, [toggleProp]: onToggle };
    const updatedProps = { ...props, [valueProp]: true };
    const user = userEvent.setup();
    const { rerender, queryClient } = render(
      <ScenarioDetailActions {...props} />,
    );

    const button = screen.getByRole('button', { name, pressed: false });
    await user.click(button);
    expect(screen.getByRole('button', { name, pressed: true })).toBe(button);
    expect(button).toHaveAttribute('aria-busy', 'true');
    // 保存中もフォーカスを残すため disabled にはせず、aria-disabled で示す
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    await user.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(false);

    await act(async () => {
      rerender(<ScenarioDetailActions {...updatedProps} />);
      request.resolve(ok(undefined));
    });
    expect(screen.getByRole('button', { name, pressed: true })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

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
      request.reject(new Error('保存に失敗'));
    });

    expect(screen.getByRole('button', { name, pressed: true })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText(errorMessage)).toBeVisible();
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(false);
  });

  it.each(preferences)('未ログインで$nameを押すとログインを案内する', async ({
    name,
    toggleProp,
    loginMessage,
  }) => {
    const openAuthPrompt = vi.fn();
    const onToggle = vi.fn(async () => ok(undefined));
    const props = { ...defaultProps, [toggleProp]: onToggle };
    const user = userEvent.setup();
    render(
      <AuthPromptContext value={openAuthPrompt}>
        <ScenarioDetailActions {...props} isLoggedIn={false} />
      </AuthPromptContext>,
    );

    const button = screen.getByRole('button', { name, pressed: false });
    await user.click(button);
    expect(openAuthPrompt).toHaveBeenCalledWith({ message: loginMessage });
    expect(onToggle).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('シナリオ ID 付きの募集ページへリンクする', () => {
    render(<ScenarioDetailActions {...defaultProps} />);

    expect(
      screen.getByRole('link', { name: 'このシナリオで募集する' }),
    ).toHaveAttribute('href', '/sessions/new?scenarioId=scn_01');
  });

  it('未ログインで募集リンクを押すと遷移先を保持してログインを案内する', async () => {
    const openAuthPrompt = vi.fn();
    const user = userEvent.setup();
    render(
      <AuthPromptContext value={openAuthPrompt}>
        <ScenarioDetailActions {...defaultProps} isLoggedIn={false} />
      </AuthPromptContext>,
    );

    await user.click(
      screen.getByRole('link', { name: 'このシナリオで募集する' }),
    );
    expect(openAuthPrompt).toHaveBeenCalledWith({
      message: 'セッションを作成するにはログインが必要です。',
      returnTo: '/sessions/new?scenarioId=scn_01',
    });
  });

  it('配布 URL があると配布ページを別タブで開くリンクを表示する', () => {
    const distributeUrl = 'https://example.com/scenario';
    render(
      <ScenarioDetailActions {...defaultProps} distributeUrl={distributeUrl} />,
    );

    const link = screen.getByRole('link', { name: '配布ページを開く' });
    expect(link).toHaveAttribute('href', distributeUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('配布 URL がないと配布ページのリンクを表示しない', () => {
    render(<ScenarioDetailActions {...defaultProps} />);

    expect(
      screen.queryByRole('link', { name: '配布ページを開く' }),
    ).not.toBeInTheDocument();
  });
});
