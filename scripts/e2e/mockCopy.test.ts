import { describe, expect, it } from 'vitest';

import { findCopyViolations } from '../../.skillshare/skills/mock-design/scripts/copy.mjs';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PARTS = fileURLToPath(
  new URL('../../docs/designs/mocks/frost/parts/', import.meta.url),
);

const part = (body: string, script = '') =>
  [
    '@@META {"title":"見本です","nav":"home"}',
    '@@BODY',
    body,
    '@@SCRIPT',
    script,
  ].join('\n');
const textsOf = (body: string, script?: string) =>
  findCopyViolations(part(body, script)).map(({ text }) => text);

describe('画面モックの説明文の検査', () => {
  it.each([
    [
      'スイッチの下の補足',
      '<span>ネタバレあり</span><span>押して開くまで、サムネイルを隠します</span>',
      '押して開くまで、サムネイルを隠します',
    ],
    [
      '話しかける文',
      '<div>まだレビューがありません。最初の感想を書いてみませんか？</div>',
      '最初の感想を書いてみませんか？',
    ],
    [
      'エラーのあとの説明',
      '<p role="status">上限の20件に達しています。1件消すと追加できます。</p>',
      '1件消すと追加できます。',
    ],
    [
      '案内文字の中の指示',
      '<input placeholder="概要を書いてください">',
      '概要を書いてください',
    ],
  ])('%sを見つける', (_, body, text) => {
    expect(textsOf(body)).toEqual([text]);
  });

  it('見つけた文の行番号を返す', () => {
    expect(
      findCopyViolations(
        part('<div>\n<p>すぐに参加が確定します。</p>\n</div>'),
      ),
    ).toEqual([{ line: 4, text: 'すぐに参加が確定します。' }]);
  });

  it.each([
    ['起きたことの知らせ', '<p>お気に入りを保存できませんでした</p>'],
    ['0件の知らせ', '<p>まだコメントはありません</p>'],
    ['見出し', '<h2>ログインが必要です</h2>'],
    [
      '確認のダイアログの本文',
      '<section role="alertdialog"><p>投票もすべて削除されます。</p></section>',
    ],
    [
      'エラーと直し方',
      '<p role="alert">見つかりません。IDを確かめてください。</p>',
    ],
    ['入力済みの文', '<textarea>初めての方も歓迎です。</textarea>'],
    ['例文の案内文字', '<input placeholder="例: 初めての方も歓迎です。">'],
    [
      '理由を書いた要素の中の文',
      '<div data-copy-ok="規約の本文"><p>日本法に準拠します。</p></div>',
    ],
  ])('%sは止めない', (_, body) => {
    expect(textsOf(body)).toEqual([]);
  });

  it('理由が空なら止める', () => {
    expect(textsOf('<p data-copy-ok="">日本法に準拠します。</p>')).toEqual([
      '日本法に準拠します。',
    ]);
  });

  describe('スクリプトの文字列', () => {
    const script = "const r = [{ desc: '席を使わずに参加します' }];";

    it('ふつうの要素に入る文を見つける', () => {
      expect(textsOf('<span>{{r.desc}}</span>', script)).toEqual([
        '席を使わずに参加します',
      ]);
    });

    it('理由を書いた要素だけに入る文は止めない', () => {
      expect(
        textsOf('<p data-copy-ok="見本: 募集文">{{r.desc}}</p>', script),
      ).toEqual([]);
    });

    it('理由の無い要素にも入る文は止める', () => {
      expect(
        textsOf(
          '<p data-copy-ok="見本: 募集文">{{r.desc}}</p><p>{{o.desc}}</p>',
          script,
        ),
      ).toEqual(['席を使わずに参加します']);
    });

    it('同じ行に理由を書いた文は止めない', () => {
      expect(
        textsOf(
          '<p>{{err}}</p>',
          "const err = '50文字までです'; // copy-ok: 入力エラー",
        ),
      ).toEqual([]);
    });
  });

  it.each(
    readdirSync(PARTS).filter((name) => name.endsWith('.part.html')),
  )('%s に、理由の無い説明文が無い', (name) => {
    expect(findCopyViolations(readFileSync(PARTS + name, 'utf8'))).toEqual([]);
  });
});
