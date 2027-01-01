/** 認証に成功したときの行き先 */
export const AUTH_RETURN_TO_KEY = 'scenario-manager:auth-return-to';
/** 認証を始めた画面。キャンセル・失敗したときに戻る */
export const AUTH_STARTED_AT_KEY = 'scenario-manager:auth-started-at';

/** このタブで始めた認証の番号。届いた結果が自分のものかを見分ける */
export const AUTH_FLOW_ID_KEY = 'scenario-manager:auth-flow-id';

/** 始めた認証の番号・行き先・戻り先を忘れる。終えた・やめた認証を、次のログインで使わないため */
export const clearAuthReturnTo = () => {
  window.sessionStorage.removeItem(AUTH_FLOW_ID_KEY);
  window.sessionStorage.removeItem(AUTH_STARTED_AT_KEY);
  window.sessionStorage.removeItem(AUTH_RETURN_TO_KEY);
};

/** 認証後の遷移先をアプリ内の相対パスに限定する。 */
export const normalizeAuthReturnTo = (value: string | null | undefined) => {
  if (
    !value?.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return '/home';
  }

  const url = new URL(value, 'https://scenario-manager.invalid');
  if (url.origin !== 'https://scenario-manager.invalid') return '/home';
  if (url.pathname.startsWith('//')) return '/home';
  if (url.pathname.startsWith('/auth/')) return '/home';

  return `${url.pathname}${url.search}${url.hash}`;
};
