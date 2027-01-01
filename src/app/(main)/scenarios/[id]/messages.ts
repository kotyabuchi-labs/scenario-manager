import { unconfirmedMessage } from '@/lib/saveFailureMessage';

export const FAVORITE_ERROR_MESSAGE = 'お気に入りを保存できませんでした';
export const PLAYED_ERROR_MESSAGE = 'プレイ済みを保存できませんでした';
export const FAVORITE_UNKNOWN_MESSAGE = unconfirmedMessage(
  'お気に入りを保存できた',
);
export const PLAYED_UNKNOWN_MESSAGE = unconfirmedMessage(
  'プレイ済みを保存できた',
);
export const REVIEW_SAVE_ERROR_MESSAGE = 'レビューを保存できませんでした';
export const REVIEW_DELETE_ERROR_MESSAGE = 'レビューを削除できませんでした';
export const REVIEW_ALREADY_POSTED_MESSAGE =
  'このシナリオのレビューは投稿済みです';
/** 応答が途切れ、送り直しても、保存されたか分からないままのときの文 */
export const REVIEW_SAVE_UNKNOWN_MESSAGE = unconfirmedMessage(
  'レビューを保存できた',
);
export const REVIEW_DELETE_UNKNOWN_MESSAGE = unconfirmedMessage(
  'レビューを削除できた',
);
export const VIDEO_SAVE_ERROR_MESSAGE = '動画を登録できませんでした';
export const VIDEO_SAVE_UNKNOWN_MESSAGE =
  unconfirmedMessage('動画を登録できた');
export const VIDEO_ALREADY_REGISTERED_MESSAGE =
  'この動画は既に登録されています';
export const VIDEO_DELETE_ERROR_MESSAGE = '動画を削除できませんでした';
export const VIDEO_DELETE_UNKNOWN_MESSAGE =
  unconfirmedMessage('動画を削除できた');
