import { unconfirmedMessage } from '@/lib/saveFailureMessage';

export const POST_FAILED_MESSAGE = 'フィードバックを送れませんでした';
export const POST_UNCONFIRMED_MESSAGE = unconfirmedMessage(
  'フィードバックを送れた',
);
export const EDIT_FAILED_MESSAGE = 'フィードバックを更新できませんでした';
export const EDIT_UNCONFIRMED_MESSAGE = unconfirmedMessage(
  'フィードバックを更新できた',
);
