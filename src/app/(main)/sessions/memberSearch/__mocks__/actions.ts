import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { mockUserSummaries } from '@/app/(main)/sessions/memberSearch/__mocks__/userSummaries';
import { MIN_QUERY_LENGTH } from '@/app/(main)/sessions/memberSearch/constants';
import { ok } from '@/types/result';

import type * as Actions from '../actions';

// 本物と同じく2文字から探し、名前に含むユーザーを返す
export const searchUsersAction = fn<typeof Actions.searchUsersAction>(
  async (query) => {
    await waitForMockAction();
    if (query.length < MIN_QUERY_LENGTH) return ok([]);
    const needle = query.toLowerCase();
    return ok(
      mockUserSummaries.filter((user) =>
        [user.user_name, user.nickname].some((name) =>
          name?.toLowerCase().includes(needle),
        ),
      ),
    );
  },
);
