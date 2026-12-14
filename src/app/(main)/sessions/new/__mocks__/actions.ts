import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { isNil } from 'ramda';
import { fn } from 'storybook/test';
import { ulid } from 'ulid';

import { mockUserSummaries } from '@/app/(main)/sessions/new/__mocks__/sessionFormMocks';
import { scenarioFixtures } from '@/app/(main)/sessions/new/_components/ScenarioSelectSection/fixtures';
import { ok } from '@/types/result';

import type * as Actions from '../actions';

export const createSessionAction = fn<typeof Actions.createSessionAction>(
  async () => {
    await waitForMockAction();
    return ok({ gameSessionId: ulid() });
  },
);

export const createSessionAndRedirect = fn<
  typeof Actions.createSessionAndRedirect
>(async () => {
  await waitForMockAction();
  return ok(undefined);
});

// 本物と同じく2文字から探し、名前に含むユーザーを返す
export const searchUsersAction = fn<typeof Actions.searchUsersAction>(
  async (query) => {
    await waitForMockAction();
    if (query.length < 2) return ok([]);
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

export const searchScenariosForSessionAction = fn<
  typeof Actions.searchScenariosForSessionAction
>(async ({ scenarioName }) => {
  await waitForMockAction();
  if (isNil(scenarioName) || scenarioName === '') return ok(scenarioFixtures);
  return ok(scenarioFixtures.filter((s) => s.name.includes(scenarioName)));
});
