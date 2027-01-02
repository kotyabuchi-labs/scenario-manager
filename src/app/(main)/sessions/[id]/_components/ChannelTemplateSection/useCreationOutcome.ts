import { useState } from 'react';

import type { SessionChannelTemplateView } from '../../../interface';

type Status = SessionChannelTemplateView['status'] | undefined;

type Outcome = 'stopped' | 'created' | undefined;

/** 届いた状態の変わり方から分かる、作成の結果 */
const outcomeOf = (previous: Status, next: Status): Outcome => {
  if (previous === 'creating' && next === 'selectable') return 'stopped';
  if (previous === 'creating' || previous === 'selectable')
    return next === 'created' ? 'created' : undefined;
  return undefined;
};

/**
 * この画面を開いている間に、作成が終わったか止まったか。
 * ほかの画面で頼まれた作成や、返事の届かなかった作成の結果も、届いた状態の変化で分かる
 */
export const useCreationOutcome = (status: Status) => {
  const [seen, setSeen] = useState<{ status: Status; outcome: Outcome }>({
    status,
    outcome: undefined,
  });
  // 取得できない間は、前の状態を覚えておく
  if (status !== seen.status && status !== 'unavailable') {
    setSeen({ status, outcome: outcomeOf(seen.status, status) });
  }
  return {
    outcome: seen.outcome,
    clearOutcome: () => setSeen({ status: seen.status, outcome: undefined }),
  };
};
