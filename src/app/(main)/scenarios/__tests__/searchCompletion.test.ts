import { describe, expect, it } from 'vitest';

describe('除外の補完と強調表示', () => {
  it('ハイフンの後で除外できるキーを補完する', () => {
    const completion = getSearchCompletions('-ta', 3, options);
    expect(completion.items).toEqual([
      {
        label: '-tags:',
        insertText: '-tags:',
        description: 'タグを除く',
        match: [1, 3],
      },
    ]);
    expect(
      getSearchCompletions('-', 1, options).items.map(({ label }) => label),
    ).toEqual(
      expect.arrayContaining(['-tags:', '-system:', '-is:', '-author:']),
    );
    expect(getSearchCompletions('-', 1, options).items).toHaveLength(4);
    const category = getSearchCompletions('-is:fa', 6, options);
    expect(category.items[0]?.label).toBe('fav');
    expect(category.range).toEqual([4, 6]);
    expect(
      getSearchCompletions('-tags:', 6, options).items.length,
    ).toBeGreaterThan(0);
  });

  it('除外キーにハイフンを含め、単独ハイフンと連続ハイフンは強調しない', () => {
    const text = '-霧 -tags:未知 -is:fav - --';
    expect(
      getSearchQueryHighlights(text, options).map(
        ({ key, value, isExcluded, isUnmatched }) => [
          text.slice(...key),
          text.slice(...value),
          isExcluded,
          isUnmatched,
        ],
      ),
    ).toEqual([
      ['-', '霧', true, false],
      ['-tags:', '未知', true, true],
      ['-is:', 'fav', true, false],
    ]);
  });
});

import {
  applySearchCompletion,
  getSearchCompletions,
  getSearchQueryHighlights,
  parseSearchQuery,
} from '../searchQuery';

const options = {
  systems: [{ systemId: 'coc', name: 'ＣｏＣ' }],
  tags: [
    { tagId: 'psychological', name: 'サイコホラー' },
    { tagId: 'horror', name: 'ホラー' },
    { tagId: 'light', name: 'ホラー（軽め）' },
    { tagId: 'mystery', name: '推理' },
    { tagId: 'comma', name: 'A,B' },
    { tagId: 'urban', name: '都市 伝説' },
    { tagId: 'quote', name: 'Quote "Tag"' },
    { tagId: 'ligature', name: 'Ｘ㍍' },
  ],
};

const complete = (text: string, caret = text.length) =>
  getSearchCompletions(text, caret, options);

describe('検索欄の補完候補', () => {
  it.each([
    ['TA', 'tags:'],
    ['tag', 'tags:'],
    ['systems', 'system:'],
    ['au', 'author:'],
    ['p', 'players:'],
    ['ti', 'time:'],
    ['i', 'is:'],
  ])('%s を正規のキー名へ補完する', (text, label) => {
    expect(complete(text)).toMatchObject({
      range: [0, text.length],
      items: [{ label, insertText: label, description: expect.any(String) }],
    });
  });

  it('カーソルがキーの途中でも語全体を差し替え、コロン直後に移動する', () => {
    const text = '深海 tax 深層';
    const completion = complete(text, '深海 ta'.length);
    const [item] = completion.items;
    expect(completion.range).toEqual([3, 6]);
    expect(item && applySearchCompletion(text, completion, item)).toEqual({
      text: '深海 tags: 深層',
      caret: '深海 tags:'.length,
    });
  });

  it('名前を正規化し、前方一致の後に部分一致を並べる', () => {
    expect(complete('tag:ﾎ').items.map(({ label }) => label)).toEqual([
      'ホラー',
      'ホラー（軽め）',
      'サイコホラー',
    ]);
    expect(complete('SYSTEMS:Co').items).toMatchObject([{ label: 'ＣｏＣ' }]);
  });

  it('ひらがなで書いた名前を、カタカナの名前へ補完し、当たった文字へ下線を引く', () => {
    expect(complete('tag:ほら').items).toMatchObject([
      { label: 'ホラー', match: [0, 2] },
      { label: 'ホラー（軽め）', match: [0, 2] },
      { label: 'サイコホラー', match: [3, 5] },
    ]);
  });

  it('表記の違いだけの名前が複数あるときは、書いた名前が指すものだけを候補から外す', () => {
    const similar = {
      systems: [],
      tags: [
        { tagId: 'hiragana', name: 'ほらー' },
        { tagId: 'katakana', name: 'ホラー' },
      ],
    };
    const labels = (text: string) =>
      getSearchCompletions(text, text.length, similar).items.map(
        ({ label }) => label,
      );

    expect(labels('tags:ほ')).toEqual(['ほらー', 'ホラー']);
    expect(labels('tags:ほらー,ホ')).toEqual(['ホラー']);
    expect(labels('tags:ホラー,ホ')).toEqual(['ほらー']);
  });

  it('正規化で長さが変わる名前も元の文字の範囲へ下線を引く', () => {
    expect(complete('tags:メー').items).toMatchObject([
      { label: 'Ｘ㍍', match: [1, 2] },
    ]);
  });

  it('同じ語の前後にある選択済みの名前を除き、途中の項目だけ補完する', () => {
    const text = '深海 tags:"A,B",ﾎラア,ホラー（軽め） author:山田';
    const completion = complete(text, '深海 tags:"A,B",ﾎ'.length);
    expect(completion.items.map(({ label }) => label)).toEqual([
      'ホラー',
      'サイコホラー',
    ]);
    const [item] = completion.items;
    const applied = item && applySearchCompletion(text, completion, item);
    expect(applied?.text).toBe(
      '深海 tags:"A,B",ホラー,ホラー（軽め） author:山田',
    );
    expect(applied && parseSearchQuery(applied.text, options).tags).toEqual([
      'comma',
      'horror',
      'light',
    ]);
  });

  it.each([
    ['tags:"A,', '"A,B"'],
    ['tags:"都市 ', '"都市 伝説"'],
    ['tags:Quo', '"Quote \\"Tag\\""'],
  ])('%s の値に必要な引用符と空白を付ける', (query, inserted) => {
    const text = 'author:山田';
    const source = query === 'tags:Quo' ? `${query} ${text}` : query;
    const completion = complete(source, query.length);
    const [item] = completion.items;
    expect(item && applySearchCompletion(source, completion, item)).toEqual({
      text: `tags:${inserted} ${query === 'tags:Quo' ? text : ''}`,
      caret: `tags:${inserted} `.length,
    });
  });

  it('空のカンマ項目を補完し、候補を8件に制限する', () => {
    const tags = Array.from({ length: 10 }, (_, index) => ({
      tagId: String(index),
      name: `候補${index}`,
    }));
    const text = 'tags:候補0,';
    const completion = getSearchCompletions(text, text.length, {
      ...options,
      tags,
    });
    expect(completion.range).toEqual([text.length, text.length]);
    expect(completion.items.map(({ label }) => label)).toEqual(
      tags.slice(1, 9).map(({ name }) => name),
    );
  });

  it('is: の値を説明付きで返し、前方一致の後に部分一致を並べる', () => {
    expect(complete('is:').items).toMatchObject([
      { label: 'fav', description: 'お気に入り' },
      { label: 'played', description: 'プレイ済み' },
      { label: 'unplayed', description: '未プレイ' },
    ]);
    expect(complete('is:PL').items).toMatchObject([
      { label: 'played' },
      { label: 'unplayed' },
    ]);
    expect(complete('is:FAV').items).toMatchObject([{ insertText: 'fav' }]);
  });

  it.each([
    'system:CoC',
    'is:fav',
  ])('%s の既知の値を書き終え、ほかに当てはまる名前がなければ候補を出さない', (text) => {
    expect(complete(text).items).toEqual([]);
  });

  it.each([
    'tags:ホラー',
    'tags:推理,ﾎﾗｰ',
  ])('%s のように書き終えた名前は外し、それを含む長い名前は候補に残す', (text) => {
    const completion = complete(text);
    expect(completion.items.map(({ label }) => label)).toEqual([
      'ホラー（軽め）',
      'サイコホラー',
    ]);
    expect(completion.isComplete).toBe(true);
  });

  it('値の途中やキーの候補では書き終えた扱いにしない', () => {
    expect(complete('tags:ホラ').isComplete).toBe(false);
    expect(complete('tags:ホラー', 'tags:ホ'.length).isComplete).toBe(false);
    expect(complete('is:pla').isComplete).toBe(false);
    expect(complete('ta').isComplete).toBe(false);
  });

  it('既知の値の途中にカーソルを置くと補完候補を返す', () => {
    expect(complete('tags:ホラー', 'tags:ホ'.length).items[0]).toMatchObject({
      label: 'ホラー',
    });
  });

  it.each([
    '',
    '深海 ',
    'author:や',
    'players:2',
    'time:3',
    'foo:ta',
    '"ta',
    'tags:不明',
  ])('%s には補完候補がない', (text) =>
    expect(complete(text).items).toEqual([]));
});

describe('検索構文の強調範囲', () => {
  it('空白・引用符・未知のキーを保ち、既知のキーと値の範囲を返す', () => {
    const text = '"tags:推理"  foo:bar TAG:"A,B",ﾎﾗｰ author:"山 田" is:';
    const ranges = getSearchQueryHighlights(text, options);
    expect(
      ranges.map(({ key, value, isUnmatched }) => ({
        key: text.slice(...key),
        value: text.slice(...value),
        isUnmatched,
      })),
    ).toEqual([
      { key: 'TAG:', value: '"A,B",ﾎﾗｰ', isUnmatched: false },
      { key: 'author:', value: '"山 田"', isUnmatched: false },
      { key: 'is:', value: '', isUnmatched: false },
    ]);
    expect(ranges[0]?.key[0]).toBe(text.indexOf('TAG:'));
  });

  it('存在しない名前を含むタグとシステムの指定にエラーを付ける', () => {
    const text = 'tags:推理,"未 登録" systems:不明 system:CoC tags:';
    expect(
      getSearchQueryHighlights(text, options).map(
        ({ isUnmatched }) => isUnmatched,
      ),
    ).toEqual([true, true, false, false]);
  });

  it('絞り込みとして成立しない分類と範囲は除き、空のキーは強調する', () => {
    const text = 'players:4-2 time: is:unknown players:2-4';
    expect(
      getSearchQueryHighlights(text, options).map(({ key, value }) =>
        text.slice(key[0], value[1]),
      ),
    ).toEqual(['time:', 'players:2-4']);
  });
});
