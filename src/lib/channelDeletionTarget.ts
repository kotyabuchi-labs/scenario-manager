/** 削除するチャンネルの呼び方。0 なら、カテゴリだけが残っている */
export const channelDeletionTarget = (channelCount: number) =>
  channelCount > 0 ? `${channelCount}個のチャンネル` : 'カテゴリ';
