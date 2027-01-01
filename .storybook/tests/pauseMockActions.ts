import { MOCK_RETRY_DELAY_MS } from '../mocks/actionDelay';

import type { Page } from '@playwright/test';

/** 止める時刻までの余裕。時計を読んでから止めるまでに遅れても、過去の時刻にならない長さにする。 */
const PAUSE_LEAD_MS = 60 * 60 * 1000;

/**
 * 画面の時計を止め、Server Action のモックの待ち時間が終わらないようにする。
 * 「保存中」のような途中の表示は、モックが終わると消える。負荷でテストの確認が遅れても
 * 見逃さないよう、ボタンを押す前に呼ぶ。続きを確かめるときは finishMockActions で進める。
 */
export const pauseMockActions = async (page: Page) => {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + PAUSE_LEAD_MS);
};

/**
 * 止めた時計をモックの待ち時間（長いほうの再取得）だけ一気に進め、終わりを待たずに続きを確かめられるようにする。
 * そのあとは、時計を普通の速さで動かす。
 */
export const finishMockActions = async (page: Page) => {
  await page.clock.fastForward(MOCK_RETRY_DELAY_MS);
  await page.clock.resume();
};
