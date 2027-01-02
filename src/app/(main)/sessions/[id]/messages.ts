export const INVALID_SESSION_ID_MESSAGE = '無効なセッションIDです';
/** 保存できなかったときの文 */
export const BASIC_INFO_FAILED_MESSAGE = '基本情報を保存できませんでした';
/** 編集しているあいだに、ほかの人が先に保存していたとき */
export const BASIC_INFO_CONFLICT_MESSAGE =
  'ほかの人が先に編集したため、基本情報を保存できませんでした';
export const MEMO_FAILED_MESSAGE = 'GMメモを保存できませんでした';
export const CHARACTER_SHEET_FAILED_MESSAGE = 'キャラシを保存できませんでした';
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
export const CHANNEL_TEMPLATE_FAILED_MESSAGE =
  'チャンネル構成を変更できませんでした';
/** 開いているあいだに、Discord でチャンネルが作られたとき */
export const CHANNELS_CREATED_MESSAGE =
  'チャンネルが作成済みのため、構成を変更できません';
export const CHANNELS_NOT_DELETED_MESSAGE = 'チャンネルを削除できませんでした';
/** 頼み直しても返事が届かず、頼めたか分からないとき */
export const CHANNEL_DELETION_UNCONFIRMED_MESSAGE =
  'サーバーに接続できず、チャンネルを削除できたか確認できませんでした';
export const CHANNEL_GUILDS_FAILED_MESSAGE = 'サーバーを取得できませんでした';
export const BOT_PERMISSIONS_FAILED_MESSAGE = 'Botの権限を確認できませんでした';
export const CHANNELS_NOT_CREATED_MESSAGE = 'チャンネルを作成できませんでした';
/** 作成の結果を読めず、作成できたか分からないとき */
export const CHANNEL_CREATION_UNCONFIRMED_MESSAGE =
  'サーバーに接続できず、チャンネルを作成できたか確認できませんでした';
export const BOT_PERMISSIONS_SHORT_MESSAGE =
  'Botの権限が足りず、チャンネルを作成できませんでした';
export const RESCHEDULE_FAILED_MESSAGE = '日程の再調整を始められませんでした';
export const APPLICATION_FAILED_MESSAGE = '参加を申請できませんでした';

/** 辞退・外す人が、ただ1人の GM のときの注意 */
export const KEEPER_LEAVES_WARNING = 'GMがいなくなります。';

/** 外す人が作成者のときの注意 */
export const creatorLosesManagementWarning = (name: string) =>
  `${name}さんは、GMがいる間はセッションの管理もできなくなります。`;
