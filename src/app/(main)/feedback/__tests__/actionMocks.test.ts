import { MOCK_ACTION_DELAY_MS } from '@storybook-mocks/actionDelay';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { logout } from '../../../(auth)/logout/__mocks__/actions';
import { setVoteAction } from '../__mocks__/actions';

describe('Storybook の Server Action モック', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('投票とログアウトは共通の待ち時間が過ぎてから成功する', async () => {
    vi.useFakeTimers();
    const onVoteComplete = vi.fn();
    const onLogoutComplete = vi.fn();
    const vote = setVoteAction('01ARZ3NDEKTSV4RRFFQ69G5FAV', true).then(
      onVoteComplete,
    );
    const signOut = logout().then(onLogoutComplete);

    await vi.advanceTimersByTimeAsync(MOCK_ACTION_DELAY_MS - 1);
    expect(onVoteComplete).not.toHaveBeenCalled();
    expect(onLogoutComplete).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await Promise.all([vote, signOut]);
    expect(onVoteComplete).toHaveBeenCalledWith({
      success: true,
      data: undefined,
    });
    expect(onLogoutComplete).toHaveBeenCalledWith({
      success: true,
      data: undefined,
    });
  });
});
