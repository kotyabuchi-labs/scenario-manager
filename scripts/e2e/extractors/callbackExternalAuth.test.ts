import { describe, expect, it } from 'vitest';

import { createSurfaceCallbackFixture as setup } from '../fixtures/surfaceCallbacks';

const lib = `/// <reference no-default-lib="true"/>
interface Function { bind(this: Function, value: unknown, ...rest: unknown[]): Function }
interface CallableFunction extends Function {}
interface Object {}
interface RegExp {}
interface Number {}
interface IArguments {}
interface Boolean {}
interface String {}
interface Array<T> { length: number }
interface Promise<T> { then<R>(onfulfilled: (value: T) => R): Promise<R> }
interface Storage { setItem(key: string, value: string): void; getItem(key: string): string | null; removeItem(key: string): void; key(index: number): string | null }
interface Location { origin: string; assign(url: string): void }
interface Window { sessionStorage: Storage; localStorage: Storage; location: Location; open(url?: string, target?: string, features?: string): Window | null }
declare function open(url?: string, target?: string, features?: string): Window | null;
declare var window: Window & typeof globalThis;
declare var sessionStorage: Storage;`;

const authJs = `
export type OAuthResponse = { data: { url: string }; error: null } | { data: { url: null }; error: { message: string } };
export interface Subscription { unsubscribe: () => void }
export default class GoTrueClient {
  signInWithOAuth(credentials: { provider: string }): Promise<OAuthResponse>;
  linkIdentity(credentials: { provider: string }): Promise<OAuthResponse>;
  unlinkIdentity(identity: { provider: string }): Promise<OAuthResponse>;
}`;

const ssr = `
import GoTrueClient from '@supabase/auth-js';
export declare function createBrowserClient(url: string, key: string): { auth: GoTrueClient };`;

const client = (module = '@supabase/ssr') => `
import { createBrowserClient } from '${module}';
export const createClient = () => {
  return createBrowserClient('url', 'key');
};`;

const files = (overrides: Record<string, string> = {}) => ({
  'lib.d.ts': lib,
  'node_modules/@supabase/auth-js/index.d.ts': authJs,
  'node_modules/@supabase/ssr/index.d.ts': ssr,
  'src/client.ts': client(),
  ...overrides,
});

const popup = ({
  storage = 'window.sessionStorage',
  binding = 'const',
  open = 'data.url',
  started = "supabase.auth.signInWithOAuth({ provider: 'discord' })",
} = {}) => `
import { createClient } from './client';
declare const pending: Promise<{ data: { url: string }; error: null }>;
const login = async () => {
  const supabase = createClient();
  ${storage}.setItem('key', 'value');
  ${binding} { data, error } = await ${started};
  if (error || !data.url) return;
  window.open(${open}, 'discord-auth', 'width=500');
};
const observed = [login];`;

const redirect = (after = '') => `
import { createClient } from './client';
const login = async () => {
  const supabase = createClient();
  await supabase.auth.signInWithOAuth({ provider: 'discord' });
  ${after}
};
const observed = [login];`;

const resolutionOf = (source: string, overrides?: Record<string, string>) => {
  const { candidate, resolve } = setup(source, files(overrides));
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

describe('外部の認証への遷移', () => {
  it('ポップアップでOAuthのURLを開くcallbackを外部への遷移とする', () => {
    expect(resolutionOf(popup())).toEqual({ kind: 'external-navigation' });
  });

  it('リダイレクトでOAuthを始めるcallbackを外部への遷移とする', () => {
    expect(resolutionOf(redirect())).toEqual({ kind: 'external-navigation' });
  });

  it('ログイン方法を足すlinkIdentityも外部への遷移とする', () => {
    const started = "supabase.auth.linkIdentity({ provider: 'google' })";
    expect(resolutionOf(popup({ started }))).toEqual({
      kind: 'external-navigation',
    });
    expect(
      resolutionOf(redirect().replace(/supabase\.auth\.sign[^;]+/, started)),
    ).toEqual({ kind: 'external-navigation' });
  });

  it('認証を始めないauthの呼び出しは未解決に残す', () => {
    expect(
      resolutionOf(redirect().replace('signInWithOAuth', 'unlinkIdentity'))
        ?.kind,
    ).toBe('unresolved');
  });

  it('auth-jsに無い同名のsignInWithOAuthは未解決に残す', () => {
    const own = `
export declare class OwnAuth { signInWithOAuth(credentials: { provider: string }): Promise<{ data: { url: string } }> }
export declare function createBrowserClient(url: string, key: string): { auth: OwnAuth };`;
    expect(
      resolutionOf(redirect(), { 'node_modules/@supabase/ssr/index.d.ts': own })
        ?.kind,
    ).toBe('unresolved');
  });

  it('別のパッケージのcreateBrowserClientから作ったclientは未解決に残す', () => {
    expect(
      resolutionOf(redirect(), {
        'node_modules/other-ssr/index.d.ts': ssr,
        'src/client.ts': client('other-ssr'),
      })?.kind,
    ).toBe('unresolved');
  });

  it('行き先の無い空のウィンドウを先に開いても外部への遷移とする', () => {
    expect(
      resolutionOf(
        popup().replace(
          'const supabase',
          "window.open('', 'discord-auth');\n  const supabase",
        ),
      ),
    ).toEqual({ kind: 'external-navigation' });
  });

  it('OAuthのURLでない値をwindow.openで開けば未解決に残す', () => {
    expect(resolutionOf(popup({ open: "'https://example.com'" }))?.kind).toBe(
      'unresolved',
    );
  });

  it('OAuthの結果をletで受けたURLを開けば未解決に残す', () => {
    expect(resolutionOf(popup({ binding: 'let' }))?.kind).toBe('unresolved');
  });

  it('OAuthのあとのlocation.assignは未解決に残す', () => {
    expect(
      resolutionOf(redirect("window.location.assign('/next');"))?.kind,
    ).toBe('unresolved');
  });

  it('OAuthの開始の呼び出しでない値のURLを開けば未解決に残す', () => {
    expect(resolutionOf(popup({ started: 'pending' }))?.kind).toBe(
      'unresolved',
    );
  });

  it('returnの一部だけがcreateBrowserClientのclientは未解決に残す', () => {
    expect(
      resolutionOf(redirect(), {
        'src/client.ts': `
import { createBrowserClient } from '@supabase/ssr';
import type GoTrueClient from '@supabase/auth-js';
declare const cached: { auth: GoTrueClient };
declare const useCached: boolean;
export const createClient = () => {
  if (useCached) return cached;
  return createBrowserClient('url', 'key');
};`,
      })?.kind,
    ).toBe('unresolved');
  });

  it.each([
    ['ブラウザー', 'window.localStorage', 'local'],
    ['自作のオブジェクト', 'store', 'unresolved'],
  ])('%sのStorageを番号で読むcallback（%s）は%sになる', (_, storage, kind) => {
    expect(
      resolutionOf(`
declare const store: Storage;
const clear = () => { ${storage}.key(0); };
const observed = [clear];`)?.kind,
    ).toBe(kind);
  });

  it('Storage型の自作のオブジェクトのsetItemは未解決に残す', () => {
    expect(
      resolutionOf(
        `declare const store: Storage;${popup({ storage: 'store' })}`,
      )?.kind,
    ).toBe('unresolved');
  });

  it('自作のStorage型のsetItemは未解決に残す', () => {
    expect(
      resolutionOf(
        `declare const store: { setItem(key: string, value: string): void };${popup({ storage: 'store' })}`,
      )?.kind,
    ).toBe('unresolved');
  });
});
