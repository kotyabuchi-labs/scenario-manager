import { expect } from '@playwright/test';

import type { Locator } from '@playwright/test';

/** 星に触れて離しても、評価の表示が変わらないことを確かめる。 */
export const expectStarsUnchangedByPointer = async (stars: Locator) => {
  const before = await stars.innerHTML();
  // 読み取り専用の星は disabled なので、操作できるかの待ちを省いて指す。
  await stars.locator('button').first().hover({ force: true });
  expect(await stars.innerHTML()).toBe(before);
  await stars.page().mouse.move(0, 0);
  expect(await stars.innerHTML()).toBe(before);
};
