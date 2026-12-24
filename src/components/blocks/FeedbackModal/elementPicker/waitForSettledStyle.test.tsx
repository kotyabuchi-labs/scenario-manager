import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForSettledStyle } from './waitForSettledStyle';

/** jsdom には無いので、変化の途中を表す最小の代わりを置く */
class FakeTransition {
  constructor(readonly finished: Promise<unknown>) {}
}

const makeElement = (animations: unknown[]) => {
  const element = document.createElement('div');
  element.getAnimations = vi.fn(() => animations as Animation[]);
  return element;
};

const watch = (element: Element) => {
  const onSettled = vi.fn();
  void waitForSettledStyle(element).then(onSettled);
  return onSettled;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('CSSTransition', FakeTransition);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('waitForSettledStyle', () => {
  it('ホバーが外れたあとに始まる色の変化が、終わるまで待つ', async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const element = makeElement([new FakeTransition(promise)]);
    const onSettled = watch(element);

    // ホバーが外れる前（すぐ）には調べない
    expect(element.getAnimations).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(element.getAnimations).toHaveBeenCalledWith({ subtree: true });
    expect(onSettled).not.toHaveBeenCalled();

    resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(onSettled).toHaveBeenCalledOnce();
  });

  it('読み込み中の印のように、終わらない動きは待たない', async () => {
    const onSettled = watch(
      makeElement([{ finished: new Promise(() => undefined) }]),
    );
    await vi.advanceTimersByTimeAsync(100);
    expect(onSettled).toHaveBeenCalledOnce();
  });

  it('変化が終わらなくても、1秒で待つのをやめる', async () => {
    const onSettled = watch(
      makeElement([new FakeTransition(new Promise(() => undefined))]),
    );
    await vi.advanceTimersByTimeAsync(999);
    expect(onSettled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onSettled).toHaveBeenCalledOnce();
  });
});
