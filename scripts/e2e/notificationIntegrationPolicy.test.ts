import { describe, expect, it } from 'vitest';

import { APPLICATION_VARIANT_ACTORS } from './applicationIntegrationPolicy';
import { NOTIFICATION_CASES } from './notificationIntegrationPolicy';

describe('通知integrationの期待値の表', () => {
  it('参加申請の表とcaseのIDが重ならない', () => {
    // 重なると、期待値の作成と実行時の照合でfixtureの解釈がずれる。
    expect(
      Object.keys(NOTIFICATION_CASES).filter((caseId) =>
        Object.hasOwn(APPLICATION_VARIANT_ACTORS, caseId),
      ),
    ).toEqual([]);
  });
});
