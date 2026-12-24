import { SessionPhases } from '@/db/enum';

import type { Database } from '@/db/types';

type SessionPhase = Database['public']['Enums']['session_phase'];

/** 今のフェーズでは受け付けない操作を断るときの文言 */
export const PHASE_DENIED_MESSAGE = '今の状態ではこの操作はできません';

/** 完了か中止で、参加やフェーズをもう変えられないセッションか。 */
export const isEndedPhase = (phase: SessionPhase): boolean =>
  phase === SessionPhases.COMPLETED.value ||
  phase === SessionPhases.CANCELLED.value;

export type { SessionPhase };
