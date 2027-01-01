import { LOGIN_PROVIDERS, type LoginProvider } from './loginProvider';

/** このブラウザーで最後にログインに成功した方法。認証のコールバックが書く */
export const LAST_LOGIN_PROVIDER_KEY = 'scenario-manager:last-login-provider';

/** 最後にログインに成功した方法。無いか、読めなければ null */
export const getLastLoginProvider = (): LoginProvider | null => {
  try {
    const saved = window.localStorage.getItem(LAST_LOGIN_PROVIDER_KEY);
    return LOGIN_PROVIDERS.find((provider) => provider === saved) ?? null;
  } catch {
    return null;
  }
};

/** 別ウィンドウや別のタブでのログインを購読する（useSyncExternalStore 用） */
export const subscribeLastLoginProvider = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
};
