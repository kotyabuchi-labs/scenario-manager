/** ログインに使える方法 */
export const LOGIN_PROVIDERS = ['discord', 'google'] as const;

type LoginProvider = (typeof LOGIN_PROVIDERS)[number];

export const LOGIN_PROVIDER_NAMES = {
  discord: 'Discord',
  google: 'Google',
} as const satisfies Record<LoginProvider, string>;

export type { LoginProvider };
