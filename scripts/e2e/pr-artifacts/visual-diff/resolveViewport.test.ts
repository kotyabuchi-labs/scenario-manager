import { describe, expect, it } from 'vitest';

import { DEFAULT_VIEWPORT, resolveViewport } from './resolveViewport';

const options = {
  desktop1920: {
    name: 'PC 1920 × 1080',
    styles: { width: '1920px', height: '1080px' },
  },
  smartphone390: {
    name: 'スマホ 390 × 844',
    styles: { width: '390px', height: '844px' },
  },
  responsive: {
    name: 'Responsive',
    styles: { width: '100%', height: '100%' },
  },
};

describe('resolveViewport', () => {
  it('Story の globals の viewport を parameters の options から引く', () => {
    expect(
      resolveViewport({
        storyGlobals: {
          viewport: { value: 'smartphone390', isRotated: false },
        },
        parameters: { viewport: { options } },
      }),
    ).toEqual({ width: 390, height: 844, label: 'スマホ 390 × 844' });
  });

  it('isRotated なら幅と高さを入れ替える', () => {
    expect(
      resolveViewport({
        storyGlobals: { viewport: { value: 'smartphone390', isRotated: true } },
        parameters: { viewport: { options } },
      }),
    ).toEqual({ width: 844, height: 390, label: 'スマホ 390 × 844（横）' });
  });

  it('旧形式の defaultViewport も読む', () => {
    expect(
      resolveViewport({
        storyGlobals: {},
        parameters: { viewport: { options, defaultViewport: 'desktop1920' } },
      }),
    ).toMatchObject({ width: 1920, height: 1080 });
  });

  it('globals の指定を defaultViewport より優先する', () => {
    expect(
      resolveViewport({
        storyGlobals: { viewport: { value: 'smartphone390' } },
        parameters: { viewport: { options, defaultViewport: 'desktop1920' } },
      }),
    ).toMatchObject({ width: 390 });
  });

  it.each([
    ['指定が無い', { storyGlobals: {}, parameters: {} }],
    [
      '名前が options に無い',
      {
        storyGlobals: { viewport: { value: 'unknown' } },
        parameters: { viewport: { options } },
      },
    ],
    [
      '大きさが px でない',
      {
        storyGlobals: { viewport: { value: 'responsive' } },
        parameters: { viewport: { options } },
      },
    ],
    ['形が想定と違う', { storyGlobals: 'x', parameters: null }],
  ])('%s場合は既定の大きさにする', (_label, input) => {
    expect(resolveViewport(input)).toEqual(DEFAULT_VIEWPORT);
  });
});
