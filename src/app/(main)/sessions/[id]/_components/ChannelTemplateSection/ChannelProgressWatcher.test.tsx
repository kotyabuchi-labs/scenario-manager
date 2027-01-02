import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getChannelProgressAction } from '../../actions';
import { ChannelProgressWatcher } from './ChannelProgressWatcher';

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
const watch = (waitingFor: 'creating' | 'deleting' = 'deleting') =>
  render(
    <ChannelProgressWatcher sessionId="session" waitingFor={waitingFor} />,
    {
      wrapper: createQueryTestWrapper({ queryClient }),
    },
  );
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** 次の確認が終わり、結果が画面に届くまで */
const passInterval = () => pass(5 * SECOND + 100);

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset();
  vi.mocked(getChannelProgressAction)
    .mockReset()
    .mockResolvedValue(ok('deleting'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('作成と削除が終わったかの確かめ直し', () => {
  it('5秒ごとに確かめ、失敗しても続け、終わったら1回だけ取り直して確かめるのをやめる', async () => {
    watch();
    await pass(0);
    vi.mocked(getChannelProgressAction).mockResolvedValueOnce(
      err(new Error('取得できませんでした')),
    );
    await passInterval();
    expect(getChannelProgressAction).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();

    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('none'));
    await passInterval();
    expect(refresh).toHaveBeenCalledOnce();
    await pass(MINUTE);
    expect(getChannelProgressAction).toHaveBeenCalledTimes(3);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('もう一度削除したときは、前の「終わった」を使わずに確かめ直す', async () => {
    vi.mocked(getChannelProgressAction).mockResolvedValueOnce(ok('none'));
    const { unmount } = watch();
    await pass(0);
    expect(refresh).toHaveBeenCalledOnce();
    unmount();
    await pass(SECOND);

    watch();
    await passInterval();
    expect(refresh).toHaveBeenCalledOnce();
    expect(getChannelProgressAction).toHaveBeenCalledTimes(3);
  });

  it('終わらなければ、12分で確かめるのをやめる', async () => {
    watch();
    await pass(15 * MINUTE);
    expect(getChannelProgressAction).toHaveBeenCalledTimes(144);
  });

  it('作成は、作り終えたら取り直し、終わらなければ20分で確かめるのをやめる', async () => {
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('creating'));
    const { unmount } = watch('creating');
    await pass(22 * MINUTE);
    expect(getChannelProgressAction).toHaveBeenCalledTimes(240);
    expect(refresh).not.toHaveBeenCalled();
    unmount();
    await pass(SECOND);

    watch('creating');
    await passInterval();
    vi.mocked(getChannelProgressAction).mockResolvedValue(ok('created'));
    await passInterval();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
