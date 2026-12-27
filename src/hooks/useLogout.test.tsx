import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useLogout } from './useLogout';

import { logout } from '@/app/(auth)/logout/actions';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { saveFormDraft } from '@/lib/formDraft';

vi.mock('@/app/(auth)/logout/actions');

it(
  'ログアウトすると、ログインし直したときに戻すための入力をブラウザーから消す',
  {
    meta: { criteria: ['common.login-expired.discard#logout'] },
  },
  async () => {
    vi.mocked(logout).mockResolvedValue({ success: true, data: undefined });
    saveFormDraft('session-create', 'viewer', { sessionName: '深海卓' });
    const { result } = renderHook(useLogout, { wrapper: JotaiProvider });

    await act(async () => result.current.handleLogout());

    expect(window.localStorage).toHaveLength(0);
  },
);
