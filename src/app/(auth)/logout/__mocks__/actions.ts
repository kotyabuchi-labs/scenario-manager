import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

import { ok } from '@/types/result';

import type * as Actions from '../actions';

// 本物は成功すると redirect で戻らないが、モックは画面を移さず、待ってから成功を返す。
export const logout = fn<typeof Actions.logout>(async () => {
  await waitForMockAction();
  return ok(undefined);
});
