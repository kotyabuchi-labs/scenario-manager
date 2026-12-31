import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isDeletingChannelsAction } from '../../actions';
import { ChannelDeletionWatcher } from './ChannelDeletionWatcher';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { err, ok } from '@/types/result';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock(
  '../../actions',
  () => import('@/__tests__/helpers/sessionDetailActions'),
);

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const queryClient = createTestQueryClient();
const watch = () =>
  render(<ChannelDeletionWatcher sessionId="session" />, {
    wrapper: createQueryTestWrapper({ queryClient }),
  });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** 次の確認が終わり、結果が画面に届くまで */
const passInterval = () => pass(5 * SECOND + 100);

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset();
  vi.mocked(isDeletingChannelsAction).mockReset().mockResolvedValue(ok(true));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('削除が終わったかの確かめ直し', () => {
  it('5秒ごとに確かめ、失敗しても続け、終わったら1回だけ取り直して確かめるのをやめる', async () => {
    watch();
    await pass(0);
    vi.mocked(isDeletingChannelsAction).mockResolvedValueOnce(
      err(new Error('取得できませんでした')),
    );
    await passInterval();
    expect(isDeletingChannelsAction).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();

    vi.mocked(isDeletingChannelsAction).mockResolvedValue(ok(false));
    await passInterval();
    expect(refresh).toHaveBeenCalledOnce();
    await pass(MINUTE);
    expect(isDeletingChannelsAction).toHaveBeenCalledTimes(3);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('もう一度削除したときは、前の「終わった」を使わずに確かめ直す', async () => {
    vi.mocked(isDeletingChannelsAction).mockResolvedValueOnce(ok(false));
    const { unmount } = watch();
    await pass(0);
    expect(refresh).toHaveBeenCalledOnce();
    unmount();
    await pass(SECOND);

    watch();
    await passInterval();
    expect(refresh).toHaveBeenCalledOnce();
    expect(isDeletingChannelsAction).toHaveBeenCalledTimes(3);
  });

  it('終わらなければ、12分で確かめるのをやめる', async () => {
    watch();
    await pass(15 * MINUTE);
    expect(isDeletingChannelsAction).toHaveBeenCalledTimes(144);
  });
});
