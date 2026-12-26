/** セッションを変える RPC が、今のフェーズではできない操作を断るときの SQLSTATE */
export const PHASE_DENIED_CODE = 'PT409';

/** DB が、権限の無い操作を断るときの SQLSTATE */
export const PERMISSION_DENIED_CODE = '42501';
