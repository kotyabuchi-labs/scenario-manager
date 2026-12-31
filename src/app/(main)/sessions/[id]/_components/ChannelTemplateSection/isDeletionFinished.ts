import type { SessionChannelTemplateView } from '../../../interface';

/** 削除を頼んだあとに届いた構成から、消し終えたと言えるか。取得できていない間は言えない */
export const isDeletionFinished = (
  template: SessionChannelTemplateView | undefined,
) => template?.status !== 'created' && template?.status !== 'unavailable';
