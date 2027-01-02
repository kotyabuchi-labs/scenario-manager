import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { findCaptureRange, measureVisibleBox } from './captureRange';

const screen = { width: 1440, height: 900 };

describe('findCaptureRange', () => {
  it('要素の左右120px・上下80pxまでを写す', () => {
    expect(
      findCaptureRange({ x: 300, y: 200, width: 600, height: 200 }, screen),
    ).toEqual({ x: 180, y: 120, width: 840, height: 360 });
  });

  it('小さい要素は真ん中に置き、720×320pxを写す', () => {
    expect(
      findCaptureRange({ x: 600, y: 400, width: 100, height: 40 }, screen),
    ).toEqual({ x: 290, y: 260, width: 720, height: 320 });
  });

  it.each([
    ['左上', { x: 10, y: 10, width: 40, height: 40 }, { x: 0, y: 0 }],
    ['右下', { x: 1390, y: 850, width: 40, height: 40 }, { x: 720, y: 580 }],
  ])('画面の%sの端では、大きさを変えずに内側へ寄せる', (_name, box, corner) => {
    expect(findCaptureRange(box, screen)).toEqual({
      ...corner,
      width: 720,
      height: 320,
    });
  });

  it('画面より広い範囲は写さない', () => {
    expect(
      findCaptureRange(
        { x: 16, y: 300, width: 358, height: 400 },
        { width: 390, height: 500 },
      ),
    ).toEqual({ x: 0, y: 0, width: 390, height: 500 });
  });
});

describe('measureVisibleBox', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  const place = (id: string, rect: DOMRect) => {
    const element = document.getElementById(id);
    if (isNil(element)) throw new Error('要素がありません');
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect);
    return element;
  };

  it('スクロールする領域と画面から、はみ出した分を除く', () => {
    document.body.innerHTML =
      '<div id="area" style="overflow-x: auto; overflow-y: auto"><div><p id="t"></p></div></div>';
    place('area', new DOMRect(100, 100, 400, 1000));
    const element = place('t', new DOMRect(120, 50, 600, 2000));
    expect(measureVisibleBox(element, screen)).toEqual({
      x: 120,
      y: 100,
      width: 380,
      height: 800,
    });
  });

  it.each([
    ['画面に固定した部品', 'fixed', 'relative'],
    ['外側を基準にしない浮いた部品', 'absolute', 'static'],
  ])('%sは、隠す外側の領域では切らない', (_name, own, outer) => {
    document.body.innerHTML = `<div id="area" style="position: ${outer}; overflow-x: hidden; overflow-y: hidden"><p id="t" style="position: ${own}"></p></div>`;
    place('area', new DOMRect(0, 0, 10, 10));
    const element = place('t', new DOMRect(120, 50, 60, 20));
    expect(measureVisibleBox(element, screen)).toMatchObject({
      width: 60,
      height: 20,
    });
  });

  it('はみ出しを隠さない親では切らない', () => {
    document.body.innerHTML = '<div id="area"><p id="t"></p></div>';
    place('area', new DOMRect(0, 0, 10, 10));
    const element = place('t', new DOMRect(120, 50, 60, 20));
    expect(measureVisibleBox(element, screen)).toEqual({
      x: 120,
      y: 50,
      width: 60,
      height: 20,
    });
  });
});
