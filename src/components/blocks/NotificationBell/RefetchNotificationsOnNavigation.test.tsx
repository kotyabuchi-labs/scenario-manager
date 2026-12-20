import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RefetchNotificationsOnNavigation } from './RefetchNotificationsOnNavigation';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

const mockPathname = vi.fn(() => '/scenarios');
vi.mock('next/navigation', () => ({ usePathname: () => mockPathname() }));

describe('画面を移るたびの通知の取り直し', () => {
  it('開いた直後は取り直さず、別の画面に移ると通知の要約を取り直す', () => {
    const queryClient = createTestQueryClient();
    const refetch = vi.spyOn(queryClient, 'refetchQueries');
    const { rerender } = render(<RefetchNotificationsOnNavigation />, {
      wrapper: createQueryTestWrapper({ queryClient }),
    });
    expect(refetch).not.toHaveBeenCalled();

    mockPathname.mockReturnValue('/sessions');
    rerender(<RefetchNotificationsOnNavigation />);

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledWith({
      queryKey: notificationKeys.summary,
    });
  });
});
