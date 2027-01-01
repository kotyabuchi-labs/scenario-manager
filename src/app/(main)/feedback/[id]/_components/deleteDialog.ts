/** 投稿を削除する確認のうち、投稿者と運営で同じ文言。運営の警告は ModeratorDeletionWarning を使う */
export const DELETE_DIALOG = {
  title: 'フィードバックを削除しますか？',
  description: (title: string) => `「${title}」を削除します。`,
  warning: '関連する投票・コメントもすべて削除されます。',
  confirmText: '削除する',
} as const;
