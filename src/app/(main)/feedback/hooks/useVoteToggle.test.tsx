import { Component } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { toggleVoteAction } from '../actions';
import { feedbackListKey } from '../feedbackQueries';
import { useVoteToggle } from './useVoteToggle';

import type { PropsWithChildren } from 'react';

vi.mock('../actions', () => ({ toggleVoteAction: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
it('送信中の同時操作を抑止し、完了後は再送できる', async () => {
  let finish:
    | ((value: Awaited<ReturnType<typeof toggleVoteAction>>) => void)
    | undefined;
  vi.mocked(toggleVoteAction).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  vi.mocked(toggleVoteAction).mockResolvedValueOnce({
    success: true,
    data: { hasVoted: false },
  });
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () => useVoteToggle('feedback-1', false, 0),
    {
      wrapper,
    },
  );
  act(() => {
    result.current.toggle();
    result.current.toggle();
  });
  expect(toggleVoteAction).toHaveBeenCalledTimes(1);
  expect(result.current.isPending).toBe(true);
  await act(async () => {
    if (!finish) throw new Error('未開始');
    finish({ success: true, data: { hasVoted: true } });
  });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: feedbackListKey });
  await act(async () => result.current.toggle());
  expect(toggleVoteAction).toHaveBeenCalledTimes(2);
  unmount();
  client.clear();
});

it('検索開始後の投票が古い初回検索結果で上書きされない', async () => {
  let finishSearch: ((value: boolean) => void) | undefined;
  const search = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          finishSearch = resolve;
        }),
    )
    .mockResolvedValue(true);
  vi.mocked(toggleVoteAction).mockResolvedValue({
    success: true,
    data: { hasVoted: true },
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () => ({
      query: useQuery({
        queryKey: [...feedbackListKey, 'viewer', 'new'],
        queryFn: search,
      }),
      vote: useVoteToggle('feedback-1', false, 0),
    }),
    { wrapper },
  );
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  act(() => result.current.vote.toggle());
  await waitFor(() => expect(toggleVoteAction).toHaveBeenCalledTimes(1));
  await act(async () => {
    if (!finishSearch) throw new Error('検索未開始');
    finishSearch(false);
  });
  await waitFor(() => expect(result.current.vote.isPending).toBe(false));
  await waitFor(() => expect(result.current.query.data).toBe(true));
  expect(search).toHaveBeenCalledTimes(2);
  unmount();
  client.clear();
});

class VoteErrorBoundary extends Component<
  PropsWithChildren,
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (this.state.failed)
      return (
        <button type="button" onClick={() => this.setState({ failed: false })}>
          再試行
        </button>
      );
    return this.props.children;
  }
}

it('投票失敗時は optimistic 値を破棄し、再表示後に再操作できる', async () => {
  let finish:
    | ((value: Awaited<ReturnType<typeof toggleVoteAction>>) => void)
    | undefined;
  vi.mocked(toggleVoteAction).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  vi.mocked(toggleVoteAction).mockResolvedValueOnce({
    success: true,
    data: { hasVoted: true },
  });
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const Vote = () => {
    const vote = useVoteToggle('feedback-1', false, 0);
    return (
      <button type="button" onClick={vote.toggle} aria-pressed={vote.hasVoted}>
        {vote.voteCount}
      </button>
    );
  };
  const view = render(
    <QueryClientProvider client={client}>
      <VoteErrorBoundary>
        <Vote />
      </VoteErrorBoundary>
    </QueryClientProvider>,
    { onCaughtError: () => undefined },
  );
  fireEvent.click(screen.getByRole('button', { name: '0' }));
  expect(
    screen.getByRole('button', { name: '1' }).getAttribute('aria-pressed'),
  ).toBe('true');
  await act(async () => {
    if (!finish) throw new Error('未開始');
    finish({ success: false, error: new Error('vote failed') });
  });
  expect(screen.getByRole('button', { name: '再試行' })).toBeTruthy();
  expect(invalidate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '再試行' }));
  expect(
    screen.getByRole('button', { name: '0' }).getAttribute('aria-pressed'),
  ).toBe('false');
  fireEvent.click(screen.getByRole('button', { name: '0' }));
  await waitFor(() => expect(toggleVoteAction).toHaveBeenCalledTimes(2));
  view.unmount();
  client.clear();
});
