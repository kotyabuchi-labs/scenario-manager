import { afterEach, describe, expect, it } from 'vitest';

import preset from './preset';

// jsdom は :focus-visible を評価できないため、Ark UI が付ける [data-focus-visible] に置き換えて一致を確かめる
const toTestSelector = (condition: string) =>
  condition
    .replaceAll('&', '*')
    .replaceAll(':focus-visible', '[data-focus-visible]');

const conditions = preset.conditions?.extend as Record<string, string>;
const focusVisible = toTestSelector(conditions.focusVisible ?? '');
const focusVisibleWithin = toTestSelector(conditions.focusVisibleWithin ?? '');

const mount = (html: string) => {
  document.body.innerHTML = html;
  return document.getElementById('target') as HTMLElement;
};

describe('focusVisible の条件', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete document.documentElement.dataset.modality;
  });

  it('キーボードで操作しているときは、ボタンにリングを出す', () => {
    document.documentElement.dataset.modality = 'keyboard';
    const button = mount(
      '<button id="target" data-focus-visible>開く</button>',
    );
    expect(button.matches(focusVisible)).toBe(true);
  });

  it('操作の記録がまだないときは、ボタンにリングを出す', () => {
    const button = mount(
      '<button id="target" data-focus-visible>開く</button>',
    );
    expect(button.matches(focusVisible)).toBe(true);
  });

  it('マウス・タップの後に戻ったフォーカスでは、ボタンにリングを出さない', () => {
    document.documentElement.dataset.modality = 'pointer';
    const button = mount(
      '<button id="target" data-focus-visible>開く</button>',
    );
    expect(button.matches(focusVisible)).toBe(false);
  });

  it('マウス・タップの後でも、チェックボックスにはリングを出さない', () => {
    document.documentElement.dataset.modality = 'pointer';
    const checkbox = mount(
      '<input id="target" type="checkbox" data-focus-visible />',
    );
    expect(checkbox.matches(focusVisible)).toBe(false);
  });

  it.each([
    ['文字入力欄', '<input id="target" type="text" data-focus-visible />'],
    ['type のない入力欄', '<input id="target" data-focus-visible />'],
    ['複数行の入力欄', '<textarea id="target" data-focus-visible></textarea>'],
    [
      '編集できる要素',
      '<div id="target" contenteditable="true" data-focus-visible></div>',
    ],
  ])('マウス・タップの後でも、%sには入力位置を示すリングを出す', (_, html) => {
    document.documentElement.dataset.modality = 'pointer';
    expect(mount(html).matches(focusVisible)).toBe(true);
  });

  it('マウス・タップの後でも、編集できない要素にはリングを出さない', () => {
    document.documentElement.dataset.modality = 'pointer';
    const element = mount(
      '<div id="target" contenteditable="false" data-focus-visible></div>',
    );
    expect(element.matches(focusVisible)).toBe(false);
  });
});

describe('focusVisibleWithin の条件', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete document.documentElement.dataset.modality;
  });

  it('キーボードで中のボタンへ移ったときは、外枠にリングを出す', () => {
    document.documentElement.dataset.modality = 'keyboard';
    const group = mount(
      '<div id="target"><button data-focus-visible>日付を選ぶ</button></div>',
    );
    expect(group.matches(focusVisibleWithin)).toBe(true);
  });

  it('マウス・タップの後に中のボタンへ戻ったフォーカスでは、外枠にリングを出さない', () => {
    document.documentElement.dataset.modality = 'pointer';
    const group = mount(
      '<div id="target"><button data-focus-visible>日付を選ぶ</button></div>',
    );
    expect(group.matches(focusVisibleWithin)).toBe(false);
  });

  it('マウス・タップで中の文字入力欄に入ったときは、外枠にリングを出す', () => {
    document.documentElement.dataset.modality = 'pointer';
    const group = mount(
      '<div id="target"><input type="text" data-focus-visible /></div>',
    );
    expect(group.matches(focusVisibleWithin)).toBe(true);
  });
});
