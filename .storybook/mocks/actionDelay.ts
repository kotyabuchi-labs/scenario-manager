/** Story で送信中の表示を確認するための既定の待ち時間（ミリ秒）。 */
export const MOCK_ACTION_DELAY_MS = 800;

/** Server Action のモックが成功を返すまで待つ。 */
export const waitForMockAction = () =>
  new Promise<void>((resolve) => setTimeout(resolve, MOCK_ACTION_DELAY_MS));
