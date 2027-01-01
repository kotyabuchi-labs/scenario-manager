import { unconfirmedMessage } from '@/lib/saveFailureMessage';

export const VOTE_FAILED_MESSAGE = '投票できませんでした';
export const VOTE_UNCONFIRMED_MESSAGE = unconfirmedMessage('投票できた');
export const VOTE_CLOSED_MESSAGE = 'この投稿への投票は終了しました';
export const ADMIN_SAVE_FAILED_MESSAGE = '管理者設定を保存できませんでした';
export const ADMIN_SAVE_UNCONFIRMED_MESSAGE = unconfirmedMessage(
  '管理者設定を保存できた',
);
export const DELETE_FAILED_MESSAGE = '投稿を削除できませんでした';
export const DELETE_UNCONFIRMED_MESSAGE =
  unconfirmedMessage('投稿を削除できた');
export const COMMENT_FAILED_MESSAGE = 'コメントを送れませんでした';
export const COMMENT_UNCONFIRMED_MESSAGE =
  unconfirmedMessage('コメントを送れた');
