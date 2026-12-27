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
import { VOTE_CLOSED_MESSAGE, VOTE_FAILED_MESSAGE } from '../messages';
import { useVoteToggle } from './useVoteToggle';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { PropsWithChildren } from 'react';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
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

it(
  '通信が途切れても画面を保ち、押す前の値に戻して知らせ、もう一度押せる',
  { meta: { criteria: ['feedback.vote.error.toast-other#no-response'] } },
  async () => {
    vi.mocked(toggleVoteAction)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ success: true, data: { hasVoted: true } });
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const Vote = () => {
      const vote = useVoteToggle('feedback-1', false, 0);
      return (
        <button
          type="button"
          onClick={vote.toggle}
          aria-pressed={vote.hasVoted}
        >
          {vote.voteCount}
        </button>
      );
    };
    const view = render(
      <QueryClientProvider client={client}>
        <JotaiProvider>
          <SystemMessage />
          <Vote />
        </JotaiProvider>
      </QueryClientProvider>,
    );
    const button = screen.getByRole('button', { name: '0' });

    fireEvent.click(button);

    expect(
      await screen.findByText(
        '投票できませんでした。時間をおいてもう一度お試しください。',
      ),
    ).toBeVisible();
    await waitFor(() => expect(button).toHaveTextContent(/^0$/));
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(invalidate).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1));
    view.unmount();
    client.clear();
  },
);

it('投票が終わっていて断られたときだけ、一覧と詳細を取り直す', async () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () => useVoteToggle('feedback-1', false, 0),
    { wrapper },
  );

  vi.mocked(toggleVoteAction).mockResolvedValueOnce({
    success: false,
    error: { message: VOTE_FAILED_MESSAGE },
  });
  await act(async () => result.current.toggle());
  expect(toggleVoteAction).toHaveBeenCalledTimes(1);
  expect(invalidate).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();

  vi.mocked(toggleVoteAction).mockResolvedValueOnce({
    success: false,
    error: { message: VOTE_CLOSED_MESSAGE },
  });
  await act(async () => result.current.toggle());
  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: feedbackListKey }),
  );
  expect(refresh).toHaveBeenCalledTimes(1);
  unmount();
  client.clear();
});
