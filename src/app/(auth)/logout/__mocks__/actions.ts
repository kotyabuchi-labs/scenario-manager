import { waitForMockAction } from '@storybook-mocks/actionDelay';
import { fn } from 'storybook/test';

// 本物は redirect で戻らない（Promise<never>）が、モックは redirect を呼ばず
// 待ってから解決するだけにするため、戻り値を Promise<void> とする。
export const logout = fn<() => Promise<void>>(async () => {
  await waitForMockAction();
});
