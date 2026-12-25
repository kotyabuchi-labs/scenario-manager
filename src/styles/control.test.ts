import { describe, expect, it } from 'vitest';

import {
  fieldFocus,
  fieldGroupFocusStyles,
  fieldGroupInvalid,
  fieldInvalid,
  triggerInvalid,
} from './control';

const firstEntry = (styles: Record<string, unknown>) =>
  Object.values(styles)[0] as Record<string, unknown>;

describe('フォーカスの見た目', () => {
  it('文字入力欄のエラーは、focusVisible で地を戻してリングを残す', () => {
    const invalid = firstEntry(fieldInvalid);
    expect(invalid).toHaveProperty('_focusVisible.outline', 'errorRing');
    expect(invalid).not.toHaveProperty('_focus');
  });

  it('ボタン型のトリガーのエラーは、キーボード操作のフォーカスだけで地を戻す', () => {
    const invalid = firstEntry(triggerInvalid);
    expect(invalid).toHaveProperty('_focusVisible.outline', 'errorRing');
    expect(invalid).not.toHaveProperty('_focus');
  });

  it('外枠と入力欄が分かれた部品のエラーは、focusVisibleWithin で地を戻す', () => {
    const invalid = firstEntry(fieldGroupInvalid);
    expect(invalid).toHaveProperty('_focusVisibleWithin.outline', 'errorRing');
    expect(invalid).not.toHaveProperty('_focusWithin');
  });

  it('外枠と入力欄が分かれた部品は、focusVisibleWithin でリングを出す', () => {
    expect(fieldGroupFocusStyles.field).toMatchObject({
      _focusVisibleWithin: fieldFocus,
    });
    expect(fieldGroupFocusStyles.field).not.toHaveProperty('_focusWithin');
  });
});
