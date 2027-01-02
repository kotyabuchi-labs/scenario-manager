import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { mockPushClient } from '../../.storybook/mocks/pushClient';
import { useLogout } from './useLogout';

import { logout } from '@/app/(auth)/logout/actions';
import { err, ok } from '@/types/result';

vi.mock('@/app/(auth)/logout/actions', () => ({ logout: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

let client: ReturnType<typeof mockPushClient> | null = null;
afterEach(() => client?.restore());

it('ログアウトできたときだけ、ブラウザのプッシュ通知の登録を取り消す', async () => {
  client = mockPushClient({ permission: 'granted', isSubscribed: true });
  const { result } = renderHook(() => useLogout());

  vi.mocked(logout).mockResolvedValueOnce(
    err({ message: 'ログアウトできませんでした' }),
  );
  act(() => result.current.handleLogout());
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(logout).toHaveBeenCalledTimes(1);
  expect(client.isSubscribed()).toBe(true);

  vi.mocked(logout).mockResolvedValueOnce(ok(undefined));
  act(() => result.current.handleLogout());
  await waitFor(() => expect(client?.isSubscribed()).toBe(false));
});
