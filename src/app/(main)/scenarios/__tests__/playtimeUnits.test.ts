import { describe, expect, it } from 'vitest';

import { hoursToMinutes, minutesToHours } from '../playtimeUnits';

describe('プレイ時間の単位換算', () => {
  it.each([null, undefined])('未入力の %s は null にする', (value) => {
    expect(minutesToHours(value)).toBeNull();
    expect(hoursToMinutes(value)).toBeNull();
  });

  it('分と時間の換算では 0 を維持する', () => {
    expect(minutesToHours(0)).toBe(0);
    expect(hoursToMinutes(0)).toBe(0);
  });

  it('表示用の時間と保存用の分は整数に四捨五入する', () => {
    expect(minutesToHours(89)).toBe(1);
    expect(minutesToHours(90)).toBe(2);
    expect(hoursToMinutes(1.125)).toBe(68);
  });
});
