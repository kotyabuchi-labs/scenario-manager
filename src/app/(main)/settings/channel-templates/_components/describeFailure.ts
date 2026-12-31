import { type SaveFailure, saveFailureMessage } from '@/lib/saveFailureMessage';

/** 画面に出す失敗の文。利用者を確認できなかったときは理由を続け、それ以外は Action の文をそのまま使う */
export const describeFailure = (summary: string, failure: SaveFailure) =>
  'reason' in failure ? saveFailureMessage(summary, failure) : failure.message;
