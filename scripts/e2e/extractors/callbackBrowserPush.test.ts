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
interface PushSubscription { toJSON(): { endpoint: string }; unsubscribe(): Promise<boolean> }
interface PushManager { getSubscription(): Promise<PushSubscription | null>; subscribe(options?: { key: string }): Promise<PushSubscription> }
interface ServiceWorkerRegistration { readonly pushManager: PushManager }
interface ServiceWorkerContainer { readonly ready: Promise<ServiceWorkerRegistration>; getRegistration(url?: string): Promise<ServiceWorkerRegistration | undefined>; register(url: string): Promise<ServiceWorkerRegistration> }
interface Navigator { readonly serviceWorker: ServiceWorkerContainer }
interface MessagePort { postMessage(message: unknown): void }
interface MessageEvent { readonly ports: { [index: number]: MessagePort } }
declare var navigator: Navigator;
declare var Notification: { requestPermission(callback?: (value: string) => void): Promise<string> };`;

const resolutionOf = (body: string, top = '') => {
  const { candidate, resolve } = setup(
    `${top}
export const toggle = async () => {
  ${body}
};
const observed = [toggle];`,
    { 'lib.d.ts': lib },
  );
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

describe('ブラウザのプッシュ通知の登録', () => {
  it.each([
    ['許可を求める', 'await Notification.requestPermission();'],
    [
      '登録して届け先を読む',
      `await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ key: 'key' });
  return subscription.toJSON();`,
    ],
    [
      '登録を取り消す',
      `const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  if (registration === undefined) return;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription === null) return;
  await subscription.unsubscribe();`,
    ],
  ])('%sだけの操作は、行き先の無い操作とみなす', (_, body) => {
    expect(resolutionOf(body)).toEqual({ kind: 'local' });
  });

  const cancel = (registration: string) =>
    `const registration = ${registration};
  await registration.pushManager.getSubscription();`;

  it.each([
    [
      '関数を渡して許可を求める',
      'await Notification.requestPermission(() => {});',
      '',
    ],
    [
      '同じ名前の自作の値に許可を求める',
      'await Notification.requestPermission();',
      `declare const Notification: { requestPermission(): Promise<string> };
export {};`,
    ],
    [
      '標準の型を名乗る値の登録を読む',
      cancel('own'),
      'declare const own: ServiceWorkerRegistration;',
    ],
    [
      '自作の navigator から登録を読む',
      cancel('await navigator.serviceWorker.ready'),
      'declare const navigator: Navigator; export {};',
    ],
    [
      '入れ替えられる変数の登録を読む',
      `let registration = await navigator.serviceWorker.ready;
  registration = own;
  await registration.pushManager.getSubscription();`,
      'declare const own: ServiceWorkerRegistration;',
    ],
  ])('%s操作は未解決に残す', (_, body, top) => {
    expect(resolutionOf(body, top)?.kind).toBe('unresolved');
  });

  const received = 'declare const event: MessageEvent;';
  it('届いた知らせへの返事だけの操作は、行き先の無い操作とみなす', () => {
    expect(
      resolutionOf("event.ports[0].postMessage('shown');", received),
    ).toEqual({ kind: 'local' });
  });

  it.each([
    [
      '関数を渡して返事をする',
      'event.ports[0].postMessage(() => {});',
      received,
    ],
    [
      '標準の型を名乗る値で返事をする',
      "own.postMessage('shown');",
      'declare const own: MessagePort;',
    ],
    [
      '自作の知らせに返事をする',
      "event.ports[0].postMessage('shown');",
      'declare const event: { ports: MessagePort[] }; export {};',
    ],
  ])('%s操作は未解決に残す', (_, body, top) => {
    expect(resolutionOf(body, top)?.kind).toBe('unresolved');
  });
});
