/** 削除するチャンネルの呼び方。0 なら、カテゴリだけが残っている */
export const channelDeletionTarget = (channelCount: number) =>
  channelCount > 0 ? `${channelCount}個のチャンネル` : 'カテゴリ';

/** 削除しきれなかったときに、主催者が確かめること */
export const CHANNEL_PERMISSION_GUIDE =
  'Bot の「チャンネルの管理」の権限を確かめてください。';
