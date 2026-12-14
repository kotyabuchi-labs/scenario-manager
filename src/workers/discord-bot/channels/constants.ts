import type { ChannelSessionRow } from './types';

/** チャンネルを作れないセッションの状態（作成済みのチャンネルは削除の対象になる） */
export const CLOSED_PHASES: ReadonlyArray<ChannelSessionRow['session_phase']> =
  ['COMPLETED', 'CANCELLED'];
