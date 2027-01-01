import { unconfirmedMessage } from '@/lib/saveFailureMessage';

export const FOLLOW_FAILED_SUMMARY = 'フォローを変更できませんでした';
export const REMOVE_FOLLOWER_FAILED_SUMMARY = 'フォロワーを外せませんでした';
export const FOLLOW_UNKNOWN_MESSAGE = unconfirmedMessage(
  'フォローを変更できた',
);
export const REMOVE_FOLLOWER_UNKNOWN_MESSAGE =
  unconfirmedMessage('フォロワーを外せた');
