export const AVAILABILITY_SAVE_FAILED_MESSAGE =
  'スケジュールを保存できませんでした';
export const SCHEDULE_CONFIRM_FAILED_MESSAGE = '日程を確定できませんでした';

/** 操作できなかったことに、その理由を続ける。理由が分からず同じ文が返ったときは、繰り返さない。 */
export const withFailureReason = (summary: string, reason: string) =>
  reason === summary ? summary : `${summary}。${reason}`;
