export const LEAVE_REQUEST = 'leave-request';

/** リンクを使わずに画面を離れる前に、document へ送る合図。leave は、確認のあとで離れるための処理。 */
export class LeaveRequest extends Event {
  constructor(readonly leave: () => void) {
    super(LEAVE_REQUEST, { cancelable: true });
  }
}

/** リンクを使わずに画面を離れてよいか。保存していない変更があれば false になり、確認を経てから leave を呼ぶ。 */
export const canLeave = (leave: () => void) =>
  document.dispatchEvent(new LeaveRequest(leave));
