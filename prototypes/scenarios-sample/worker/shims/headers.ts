import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

import { requestContext } from '../context';

import type { CookieOptions } from 'hono/utils/cookie';

/** next/headers の cookies() の代わり。書き込みは応答の Set-Cookie に載せる */
export const cookies = async () => {
  const c = requestContext();
  return {
    get: (name: string) => {
      const value = getCookie(c, name);
      return value === undefined ? undefined : { name, value };
    },
    getAll: () =>
      Object.entries(getCookie(c)).map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: CookieOptions) =>
      setCookie(c, name, value, options),
    delete: (name: string) => deleteCookie(c, name),
  };
};
