import { beforeEach } from 'vitest';

import { setImmediate } from 'node:timers/promises';

// 同期で git を呼ぶテストが続くと、ワーカーが本体からの返事を読めない。返事は届いていても
// 60秒で `Timeout calling "onTaskUpdate"` になり、全件通っても実行が失敗する。
// テストの合間にイベントループへ戻し、返事を読ませる。
beforeEach(async () => {
  await setImmediate();
});
