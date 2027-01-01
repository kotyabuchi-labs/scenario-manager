// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { AUTH_FLOW_COOKIE_NAME, parseAuthFlow, saveAuthFlow } from './authFlow';

const FLOW = {
  id: 'flow-1',
  provider: 'google',
  isPopup: true,
  linkFrom: null,
} as const;

afterEach(() => {
  // biome-ignore lint/suspicious/noDocumentCookie: テストで残した Cookie を消す
  document.cookie = `${AUTH_FLOW_COOKIE_NAME}=; Path=/; Max-Age=0`;
});

describe('認証を始めた目印', () => {
  it('残した内容を、コールバックで読み戻せる', () => {
    saveAuthFlow(FLOW);

    const [name, value = ''] = document.cookie.split('=');

    expect(name).toBe(AUTH_FLOW_COOKIE_NAME);
    expect(parseAuthFlow(value)).toEqual(FLOW);
  });

  it('連携は、始めた節を添えて読み戻せる', () => {
    saveAuthFlow({ ...FLOW, linkFrom: 'discord' });

    expect(parseAuthFlow(document.cookie.split('=')[1])).toEqual({
      ...FLOW,
      linkFrom: 'discord',
    });
  });

  it('やり直すと、前の目印を置き換える', () => {
    saveAuthFlow(FLOW);
    saveAuthFlow({ ...FLOW, id: 'flow-2' });

    expect(document.cookie.split(';')).toHaveLength(1);
    expect(document.cookie).toContain('flow-2');
  });

  it.each([
    ['無い', undefined],
    ['形が違う', 'popup'],
    ['知らない方法', 'github.popup.login.flow-1'],
    ['番号が無い', 'google.popup.login.'],
    ['知らない目的', 'google.popup.unlink.flow-1'],
  ])('%sときは、目印なしとして扱う', (_, value) => {
    expect(parseAuthFlow(value)).toBeNull();
  });
});
