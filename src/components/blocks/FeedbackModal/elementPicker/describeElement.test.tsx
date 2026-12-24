import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { describeElement, findPickTarget } from './describeElement';

const setBody = (html: string) => {
  document.body.innerHTML = html;
};

const get = (selector: string) => {
  const element = document.querySelector(selector);
  if (isNil(element)) throw new Error(`${selector} が見つかりません`);
  return element;
};

afterEach(() => {
  setBody('');
  vi.restoreAllMocks();
});

describe('findPickTarget', () => {
  it.each([
    [
      'ボタンの中のアイコン',
      '<button><svg><path /></svg></button>',
      'path',
      'button',
    ],
    ['リンクの中の文字', '<a href="/x"><b>詳細</b></a>', 'b', 'a'],
    ['役割がボタンの要素の中', '<div role="button"><i>1</i></div>', 'i', 'div'],
    ['操作部品の外のアイコン', '<p><svg><path /></svg></p>', 'path', 'svg'],
    ['操作部品の外の文字', '<p><b>強調</b></p>', 'b', 'b'],
  ])('%s', (_name, html, pressed, expected) => {
    setBody(html);
    expect(findPickTarget(get(pressed))).toBe(get(expected));
  });
});

describe('describeElement の種類', () => {
  it.each([
    ['<button id="t">送る</button>', 'BUTTON'],
    ['<input id="t" type="submit">', 'BUTTON'],
    ['<a id="t" href="/x">詳細</a>', 'LINK'],
    ['<input id="t">', 'INPUT'],
    ['<button id="t" role="combobox">選ぶ</button>', 'INPUT'],
    ['<h2 id="t">見出し</h2>', 'HEADING'],
    ['<img id="t" alt="海">', 'IMAGE'],
    ['<p id="t">本文</p>', 'TEXT'],
    ['<div id="t"><p>本文</p></div>', 'AREA'],
  ])('%s は %s', (html, kind) => {
    setBody(html);
    expect(describeElement(get('#t')).kind).toBe(kind);
  });
});

describe('describeElement の文言', () => {
  it.each([
    [
      'aria-label を先に使う',
      '<button id="t" aria-label="閉じる">×</button>',
      '閉じる',
    ],
    ['画像は代わりの文', '<img id="t" alt="海辺の町">', '海辺の町'],
    [
      '空白をまとめる',
      '<div id="t"><b>残り</b>\n  <i>3席</i></div>',
      '残り 3席',
    ],
    [
      '文字の無い入力欄は記入例',
      '<input id="t" placeholder="題名で探す">',
      '題名で探す',
    ],
    [
      '見えない文字は除く',
      '<p id="t">表<b hidden>裏1</b><b style="display:none">裏2</b></p>',
      '表',
    ],
    ['何も無ければ null', '<div id="t"></div>', null],
  ])('%s', (_name, html, label) => {
    setBody(html);
    expect(describeElement(get('#t')).label).toBe(label);
  });

  it('80文字を超える文言は、絵文字を1文字と数えて先頭の80文字にする', () => {
    setBody(`<p id="t">${'🎲'.repeat(80)}続き</p>`);
    expect(describeElement(get('#t')).label).toBe('🎲'.repeat(80));
  });

  it.each([
    ['入力欄', '<input value="秘密">'],
    ['複数行の入力欄', '<textarea>秘密</textarea>'],
    ['選択欄', '<select><option selected>秘密</option></select>'],
    ['編集できる領域', '<div contenteditable="true"><p>秘密</p></div>'],
    [
      'Ark の選択欄の値',
      '<button><span data-part="value-text">秘密</span></button>',
    ],
    [
      'タグ入力',
      '<div role="listbox"><span role="option" data-user-value>秘密</span></div>',
    ],
  ])('%s に入れた値を、まわりの文言に含めない', (_name, field) => {
    setBody(`<form id="t"><label>名前</label>${field}</form>`);
    expect(describeElement(get('#t')).label).toBe('名前');
  });

  it.each([
    [
      '編集できる領域の文',
      '<div contenteditable="true"><p id="t">秘密</p></div>',
    ],
    [
      '編集できる領域の画像',
      '<div contenteditable="true"><img id="t" alt="秘密"></div>',
    ],
    [
      'タグ入力の削除ボタン',
      '<span role="option" data-user-value><button id="t" aria-label="秘密を削除"></button></span>',
    ],
  ])('%s を選んでも、書いた文字を含めない', (_name, html) => {
    setBody(html);
    expect(describeElement(get('#t')).label).toBeNull();
  });

  it('大きい要素では、先頭の80文字を読んだところで止める', () => {
    setBody(`<div id="t">${'<p>十文字ずつの長い文章</p>'.repeat(100)}</div>`);
    const readStyle = vi.spyOn(window, 'getComputedStyle');
    expect(describeElement(get('#t')).label).toHaveLength(80);
    expect(readStyle.mock.calls.length).toBeLessThan(15);
    readStyle.mockRestore();
  });
});

describe('利用者が書いた内容を映した場所', () => {
  const html =
    '<section>見え方<div data-user-value><b>秘密の計画</b></div></section>';

  it('含む要素の文言には、映した内容を入れない', () => {
    setBody(html);
    expect(describeElement(get('section')).label).toBe('見え方');
  });

  it('その中の要素は、文言を空にする', () => {
    setBody(html);
    expect(describeElement(get('b')).label).toBeNull();
  });
});

describe('describeElement の CSS セレクタ', () => {
  it('body からの道筋で、同じタグが並ぶところは何番目かを付ける', () => {
    setBody('<main><p>1</p><p>2</p><section><b>3</b></section></main>');
    expect(describeElement(get('p:nth-of-type(2)')).selector).toBe(
      'body > main > p:nth-of-type(2)',
    );
    expect(describeElement(get('b')).selector).toBe(
      'body > main > section > b',
    );
  });

  it('決まった id があれば、そこから始める', () => {
    setBody('<main id="recruit-list"><p>1</p></main>');
    expect(describeElement(get('p')).selector).toBe('#recruit-list > p');
  });

  it.each([
    '_r_1_-title',
    'tabs:_r_1_:panel',
    'field-_r_1_',
  ])('開くたびに変わる id（%s）は使わない', (id) => {
    setBody(`<main id="${id}"><p>1</p></main>`);
    expect(describeElement(get('p')).selector).toBe('body > main > p');
  });

  it('1000文字を超えるときは、外側の要素を省く', () => {
    const depth = 200;
    setBody(
      `${'<section>'.repeat(depth)}<b>奥</b>${'</section>'.repeat(depth)}`,
    );
    const { selector } = describeElement(get('b'));
    expect(selector.length).toBeLessThanOrEqual(1000);
    expect(selector.length).toBeGreaterThan(980);
    expect(selector).toMatch(/^section > .*section > b$/);
  });
});

it('位置と大きさは、見えている範囲の左上から測った整数にする', () => {
  setBody('<p id="t">本文</p>');
  vi.spyOn(get('#t'), 'getBoundingClientRect').mockReturnValue(
    new DOMRect(10.4, -20.6, 99.5, 0.2),
  );
  expect(describeElement(get('#t'))).toMatchObject({
    positionX: 10,
    positionY: -21,
    width: 100,
    height: 0,
  });
});
