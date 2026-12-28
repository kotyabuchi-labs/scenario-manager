export const INVALID_SESSION_ID_MESSAGE = '無効なセッションIDです';
/** 保存できなかったときの文。応答が返らないときは画面側でも使う。 */
export const BASIC_INFO_FAILED_MESSAGE = '基本情報の更新に失敗しました';
export const MEMO_FAILED_MESSAGE = 'メモの更新に失敗しました';
export const CHARACTER_SHEET_FAILED_MESSAGE =
  'キャラシの URL を保存できませんでした';
export const ADD_PARTICIPANT_FAILED_MESSAGE = '参加者を追加できませんでした';
/** 参加者を追加する画面で、加える人が選ばれていないとき */
export const ADD_PARTICIPANT_USER_REQUIRED_MESSAGE =
  '追加する利用者を選んでください';
export const REMOVE_PARTICIPANT_FAILED_MESSAGE = '参加者を外せませんでした';
export const PLAYER_SLOTS_FAILED_MESSAGE = 'PC番号を保存できませんでした';
/** 開いているあいだに、別の進行役が番号を変えていたとき */
export const PLAYER_SLOTS_CONFLICT_MESSAGE =
  'ほかの画面で先に番号が変更されました。いまの番号を確かめて、もう一度選んでください';
/** 開いているあいだに、セッションが終わったか、プレイヤーが参加をやめたとき */
export const PLAYER_SLOTS_DENIED_MESSAGE =
  'セッションの状態か参加者が変わったため、PC番号を保存できませんでした';
export const RESCHEDULE_FAILED_MESSAGE = '日程の再調整を始められませんでした';
export const APPLICATION_FAILED_MESSAGE = '参加申請に失敗しました';

/** 参加申請の途中でログインが切れていたときに、ログインの案内に添える文 */
export const APPLICATION_NOT_SENT_SUMMARY = '参加を申請できませんでした';

/** 辞退・外す人が、ただ1人の GM のときの注意 */
export const KEEPER_LEAVES_WARNING = 'GMがいなくなります。';

/** 外す人が作成者のときの注意 */
export const creatorLosesManagementWarning = (name: string) =>
  `${name}さんは、GMがいる間はセッションの管理もできなくなります。`;
