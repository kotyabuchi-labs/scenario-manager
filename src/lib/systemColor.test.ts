import { describe, expect, it } from 'vitest';

import { deriveSystemColors, systemColorStyle } from './systemColor';

describe('deriveSystemColors', () => {
  it('基準色の色相を保ったまま、淡い地と濃い文字を導出する', () => {
    const colors = deriveSystemColors('oklch(0.674 0.103 245)');
    expect(colors?.tint).toBe('oklch(0.94 0.019 245)');
    expect(colors?.text).toBe('oklch(0.45 0.093 245)');
  });

  it('未設定・不正な値は null を返す', () => {
    expect(deriveSystemColors(null)).toBeNull();
    expect(deriveSystemColors('')).toBeNull();
    expect(deriveSystemColors('#ff0000')).toBeNull();
  });
});

describe('systemColorStyle', () => {
  it('CSS 変数を注入する style を返す', () => {
    expect(systemColorStyle('oklch(0.674 0.103 20)')).toEqual({
      '--system-tint': 'oklch(0.94 0.019 20)',
      '--system-text': 'oklch(0.45 0.093 20)',
    });
  });

  it('色が無ければ undefined を返す', () => {
    expect(systemColorStyle(undefined)).toBeUndefined();
  });
});
