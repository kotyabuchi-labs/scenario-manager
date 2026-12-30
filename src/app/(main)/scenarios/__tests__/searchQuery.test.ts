import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTER } from '../searchParams';
import { parseSearchQuery, serializeSearchQuery } from '../searchQuery';

import type {
  SystemItem,
  TagItem,
} from '@/components/blocks/FilterPanel/interface';
import type { FilterParams } from '../searchParams';

const systems: SystemItem[] = [
  { systemId: 'coc7', name: 'ＣｏＣ７' },
  { systemId: 'sw25', name: 'ソード・ワールド2.5' },
  { systemId: 'space-system', name: 'Space System' },
  { systemId: 'comma-system', name: 'C,D' },
];

const tags: TagItem[] = [
  { tagId: 'horror', name: 'ホラー' },
  { tagId: 'mystery', name: 'ミステリー' },
  { tagId: 'sf', name: 'ＳＦ' },
  { tagId: 'urban-legend', name: '都市 伝説' },
  { tagId: 'comma', name: 'A,B' },
  { tagId: 'quote', name: 'Quote "Tag"' },
];

const options = { systems, tags };

describe('除外の検索構文', () => {
  it('別名・複数値・引用符を解釈して往復できる', () => {
    const parsed = parseSearchQuery(
      '海 -tag:ホラー -tags:"A,B" -system:coc7 -systems:"Space System" -is:fav -is:played -author:"山田 太郎" -author:鈴木 -霧 -"深い 森" - --',
      options,
    );
    expect(parsed).toMatchObject({
      q: '海 - --',
      notTags: ['horror', 'comma'],
      notSystems: ['coc7', 'space-system'],
      notIs: ['fav', 'played'],
      notAuthor: ['山田 太郎', '鈴木'],
      notQ: ['霧', '深い 森'],
    });
    expect(
      parseSearchQuery(serializeSearchQuery(parsed, options), options),
    ).toEqual(parsed);
  });

  it('同じ条件は後から指定した側を採用する', () => {
    expect(
      parseSearchQuery(
        'tags:ホラー -tag:ホラー -system:coc7 systems:ＣｏＣ７ is:fav -is:fav -is:played is:played author:山田 -author:山田 -author:鈴木 author:鈴木 霧 -霧 -海 海 tag:未知 -tags:未知',
        options,
      ),
    ).toMatchObject({
      tags: [],
      notTags: ['horror'],
      systems: ['coc7'],
      notSystems: [],
      is: 'played',
      notIs: ['fav'],
      author: '鈴木',
      notAuthor: ['山田'],
      q: '海',
      notQ: ['霧'],
      unmatched: ['-tags:未知'],
    });
  });

  it('引用符で始まるハイフン付きの語は除外せず往復できる', () => {
    const parsed = parseSearchQuery('"-霧" "-" -- "--海"', options);
    expect(parsed).toMatchObject({ q: '-霧 - -- --海', notQ: [] });
    expect(
      parseSearchQuery(serializeSearchQuery(parsed, options), options),
    ).toEqual(parsed);
  });

  it('引用した検索語の一部と同じ除外語があっても往復できる', () => {
    const parsed = parseSearchQuery('"深い 森" -深い', options);
    expect(parsed).toMatchObject({ q: '深い 森', notQ: ['深い'] });
    expect(
      parseSearchQuery(serializeSearchQuery(parsed, options), options),
    ).toEqual(parsed);
  });
});

const createParams = (overrides: Partial<FilterParams> = {}): FilterParams => ({
  ...DEFAULT_FILTER,
  ...overrides,
});

describe('検索構文を条件へ変換する', () => {
  describe('各検索キーの解釈', () => {
    it('シナリオ名の語と作者を解釈できる', () => {
      const result = parseSearchQuery('狂気山脈 author:山田', options);

      expect(result).toEqual(createParams({ q: '狂気山脈', author: '山田' }));
    });

    it('tagとtagsを同じタグ条件として解釈できる', () => {
      const result = parseSearchQuery('tag:ホラー tags:ミステリー', options);

      expect(result).toEqual(createParams({ tags: ['horror', 'mystery'] }));
    });

    it('systemとsystemsを同じシステム条件として解釈できる', () => {
      const result = parseSearchQuery(
        'system:CoC7 systems:ソード・ワールド2.5',
        options,
      );

      expect(result).toEqual(createParams({ systems: ['coc7', 'sw25'] }));
    });

    it('playersとtimeとisを解釈できる', () => {
      const result = parseSearchQuery(
        'players:2-4 time:3-6 is:played',
        options,
      );

      expect(result).toEqual(
        createParams({
          minPlayer: 2,
          maxPlayer: 4,
          minPlaytime: 3,
          maxPlaytime: 6,
          is: 'played',
        }),
      );
    });
  });

  describe('表記ゆれと区切り', () => {
    it('キーの大文字小文字を区別しない', () => {
      const result = parseSearchQuery(
        'AUTHOR:山田 TaGs:ホラー SyStEm:CoC7 PLAYERS:3 TIME:5 IS:fav',
        options,
      );

      expect(result).toEqual(
        createParams({
          author: '山田',
          tags: ['horror'],
          systems: ['coc7'],
          minPlayer: 3,
          maxPlayer: 3,
          minPlaytime: 5,
          maxPlaytime: 5,
          is: 'fav',
        }),
      );
    });

    it('名前の大文字小文字と全角半角を区別しない', () => {
      const result = parseSearchQuery('systems:coc7 tags:sf', options);

      expect(result).toEqual(createParams({ systems: ['coc7'], tags: ['sf'] }));
    });

    it('名前のひらがなとカタカナを区別しない', () => {
      const result = parseSearchQuery(
        'systems:そーど・わーるど２.５ tags:ほらー,ﾐｽﾃﾘｰ',
        options,
      );

      expect(result).toEqual(
        createParams({ systems: ['sw25'], tags: ['horror', 'mystery'] }),
      );
    });

    it('ひらがなとカタカナの違いだけの指定を、同じ条件として後の指定だけを残す', () => {
      const result = parseSearchQuery(
        'author:やまだ -author:ヤマダ 霧のとう -霧のトウ',
        options,
      );

      expect(result).toEqual(
        createParams({ notAuthor: ['ヤマダ'], notQ: ['霧のトウ'] }),
      );
    });

    it(
      '表記の違いだけの名前が複数あるときは、書いた文字と同じ名前を選ぶ',
      { meta: { criteria: ['scenarios.browse.keyword.exact-name-first'] } },
      () => {
        const similar = {
          systems: [
            { systemId: 'katakana-system', name: 'エモクロア' },
            { systemId: 'hiragana-system', name: 'えもくろあ' },
          ],
          tags: [
            { tagId: 'hiragana', name: 'ほらー' },
            { tagId: 'katakana', name: 'ホラー' },
          ],
        };

        expect(
          parseSearchQuery('tags:ホラー system:えもくろあ', similar),
        ).toEqual(
          createParams({ tags: ['katakana'], systems: ['hiragana-system'] }),
        );
        expect(
          parseSearchQuery('tags:ほらー system:エモクロア', similar),
        ).toEqual(
          createParams({ tags: ['hiragana'], systems: ['katakana-system'] }),
        );
      },
    );

    it('全角空白も条件の区切りとして扱う', () => {
      const result = parseSearchQuery(
        'author:山田　tags:ホラー　狂気山脈',
        options,
      );

      expect(result).toEqual(
        createParams({
          author: '山田',
          tags: ['horror'],
          q: '狂気山脈',
        }),
      );
    });

    it(
      '引用符内の空白・カンマ・エスケープした引用符を名前に含める',
      {
        meta: { criteria: ['scenarios.browse.keyword.quoted-value'] },
      },
      () => {
        const result = parseSearchQuery(
          'author:"山田 太郎" system:"Space System","C,D" tags:"都市 伝説","A,B","Quote \\"Tag\\""',
          options,
        );

        expect(result).toEqual(
          createParams({
            author: '山田 太郎',
            systems: ['space-system', 'comma-system'],
            tags: ['urban-legend', 'comma', 'quote'],
          }),
        );
        expect(parseSearchQuery('author:"山田,太郎"', options)).toEqual(
          createParams({ author: '山田,太郎' }),
        );
      },
    );

    it('カンマ区切りのタグとシステムを複数解釈できる', () => {
      const result = parseSearchQuery(
        'tags:ホラー,ミステリー systems:CoC7,ソード・ワールド2.5',
        options,
      );

      expect(result).toEqual(
        createParams({
          tags: ['horror', 'mystery'],
          systems: ['coc7', 'sw25'],
        }),
      );
    });
  });

  describe('範囲指定', () => {
    it('下限と上限の範囲を解釈できる', () => {
      const result = parseSearchQuery('players:2-4 time:3-6', options);

      expect(result).toEqual(
        createParams({
          minPlayer: 2,
          maxPlayer: 4,
          minPlaytime: 3,
          maxPlaytime: 6,
        }),
      );
    });

    it('下限のみの範囲を解釈できる', () => {
      const result = parseSearchQuery('players:2- time:3-', options);

      expect(result).toEqual(
        createParams({
          minPlayer: 2,
          maxPlayer: null,
          minPlaytime: 3,
          maxPlaytime: null,
        }),
      );
    });

    it('上限のみの範囲を解釈できる', () => {
      const result = parseSearchQuery('players:-4 time:-6', options);

      expect(result).toEqual(
        createParams({
          minPlayer: null,
          maxPlayer: 4,
          minPlaytime: null,
          maxPlaytime: 6,
        }),
      );
    });

    it('単一の数値を下限と上限の両方に設定する', () => {
      const result = parseSearchQuery('players:3 time:5', options);

      expect(result).toEqual(
        createParams({
          minPlayer: 3,
          maxPlayer: 3,
          minPlaytime: 5,
          maxPlaytime: 5,
        }),
      );
    });
  });

  describe('解釈できない指定', () => {
    it(
      '知らないキー・読めない範囲・無効な is の値は、書いたままシナリオ名の語にする',
      {
        meta: { criteria: ['scenarios.browse.keyword.invalid-as-word'] },
      },
      () => {
        const text =
          '深い foo:bar players:abc players:5-2 time:1.5 time:9-3 is:archived 霧';

        expect(parseSearchQuery(text, options)).toEqual(
          createParams({ q: text }),
        );
      },
    );

    it('数値でない範囲と下限が上限より大きい範囲はシナリオ名の語にする', () => {
      const result = parseSearchQuery(
        'players:abc players:5-2 time:1.5 time:9-3',
        options,
      );

      expect(result).toEqual(
        createParams({ q: 'players:abc players:5-2 time:1.5 time:9-3' }),
      );
    });

    it('無効なisの値はシナリオ名の語にする', () => {
      const result = parseSearchQuery('is:archived', options);

      expect(result).toEqual(createParams({ q: 'is:archived' }));
    });

    it('未知のキーはシナリオ名の語にする', () => {
      const result = parseSearchQuery('深い foo:bar 霧', options);

      expect(result).toEqual(createParams({ q: '深い foo:bar 霧' }));
    });

    it('存在しないタグとシステムは正規化したキーでunmatchedに残す', () => {
      const result = parseSearchQuery(
        'tag:未知タグ system:未知システム',
        options,
      );

      expect(result).toEqual(
        createParams({
          unmatched: ['tags:未知タグ', 'systems:未知システム'],
        }),
      );
    });

    it('入力途中の空の値や空の項目は指定がないものとして捨てる', () => {
      const result = parseSearchQuery(
        'tags: system:CoC7, tags:ホラー,,',
        options,
      );

      expect(result).toEqual(
        createParams({ systems: ['coc7'], tags: ['horror'] }),
      );
    });
  });

  describe('重複するキー', () => {
    it(
      'タグとシステムを2回以上書くと、カンマで並べたときと同じ条件になる',
      {
        meta: { criteria: ['scenarios.browse.keyword.list-accumulates'] },
      },
      () => {
        const result = parseSearchQuery(
          'tags:ホラー tags:ミステリー system:CoC7 system:ソード・ワールド2.5',
          options,
        );

        expect(result).toEqual(
          createParams({
            tags: ['horror', 'mystery'],
            systems: ['coc7', 'sw25'],
          }),
        );
        expect(result).toEqual(
          parseSearchQuery(
            'tags:ホラー,ミステリー system:CoC7,ソード・ワールド2.5',
            options,
          ),
        );
      },
    );

    it(
      '同じタグ・システムの含める指定と除く指定は、後に書いた方を使う',
      {
        meta: {
          criteria: ['scenarios.browse.keyword.include-exclude-later-wins'],
        },
      },
      () => {
        expect(
          parseSearchQuery(
            'tags:ホラー -tags:ホラー system:CoC7 -system:CoC7',
            options,
          ),
        ).toEqual(createParams({ notTags: ['horror'], notSystems: ['coc7'] }));
        expect(
          parseSearchQuery(
            '-tags:ホラー tags:ホラー -system:CoC7 system:CoC7',
            options,
          ),
        ).toEqual(createParams({ tags: ['horror'], systems: ['coc7'] }));
      },
    );

    it('タグとシステムは重複を除いた和集合にする', () => {
      const result = parseSearchQuery(
        'tag:ホラー tags:ミステリー,ホラー system:CoC7 systems:ソード・ワールド2.5,CoC7',
        options,
      );

      expect(result).toEqual(
        createParams({
          tags: ['horror', 'mystery'],
          systems: ['coc7', 'sw25'],
        }),
      );
    });

    it(
      'author・players・time・isは後の指定を優先する',
      {
        meta: { criteria: ['scenarios.browse.keyword.later-wins'] },
      },
      () => {
        const result = parseSearchQuery(
          'author:山田 author:佐藤 players:2-4 players:5 time:1-2 time:-6 is:fav is:unplayed',
          options,
        );

        expect(result).toEqual(
          createParams({
            author: '佐藤',
            minPlayer: 5,
            maxPlayer: 5,
            minPlaytime: null,
            maxPlaytime: 6,
            is: 'unplayed',
          }),
        );
      },
    );
  });

  describe('空文字', () => {
    it('条件を持たない初期値を返す', () => {
      expect(parseSearchQuery('', options)).toEqual(createParams());
    });
  });
});

describe('条件を検索構文へ変換する', () => {
  describe('出力順序と表記', () => {
    it('qからunmatchedまで決められた順序で出力する', () => {
      const result = serializeSearchQuery(
        createParams({
          q: '狂気山脈',
          author: '山田',
          systems: ['coc7', 'sw25'],
          tags: ['horror', 'mystery'],
          minPlayer: 2,
          maxPlayer: 4,
          minPlaytime: 3,
          maxPlaytime: 6,
          is: 'fav',
          unmatched: ['tags:未知'],
        }),
        options,
      );

      expect(result).toBe(
        '狂気山脈 author:山田 system:ＣｏＣ７,ソード・ワールド2.5 tags:ホラー,ミステリー players:2-4 time:3-6 is:fav tags:未知',
      );
    });

    it('空白・カンマ・引用符を含む名前を引用符で囲み引用符をエスケープする', () => {
      const result = serializeSearchQuery(
        createParams({
          author: '山田 太郎',
          systems: ['space-system'],
          tags: ['urban-legend', 'comma', 'quote'],
        }),
        options,
      );

      expect(result).toBe(
        'author:"山田 太郎" system:"Space System" tags:"都市 伝説","A,B","Quote \\"Tag\\""',
      );
    });

    it('両端・下限のみ・上限のみ・単一値の範囲を出力する', () => {
      expect(
        serializeSearchQuery(
          createParams({ minPlayer: 2, maxPlayer: 4 }),
          options,
        ),
      ).toBe('players:2-4');
      expect(
        serializeSearchQuery(
          createParams({ minPlayer: 2, maxPlayer: null }),
          options,
        ),
      ).toBe('players:2-');
      expect(
        serializeSearchQuery(
          createParams({ minPlaytime: null, maxPlaytime: 4 }),
          options,
        ),
      ).toBe('time:-4');
      expect(
        serializeSearchQuery(
          createParams({ minPlaytime: 3, maxPlaytime: 3 }),
          options,
        ),
      ).toBe('time:3');
    });
  });

  describe('出力対象外', () => {
    it('一覧に存在しないIDのタグとシステムは出力しない', () => {
      const result = serializeSearchQuery(
        createParams({
          systems: ['deleted-system', 'coc7'],
          tags: ['deleted-tag', 'horror'],
        }),
        options,
      );

      expect(result).toBe('system:ＣｏＣ７ tags:ホラー');
    });

    it('空の条件は空文字で出力する', () => {
      expect(serializeSearchQuery(createParams(), options)).toBe('');
    });
  });
});

describe('検索構文の往復変換', () => {
  it('すべての基本条件を往復して元の値に戻せる', () => {
    const params = createParams({
      q: '狂気山脈',
      author: '山田',
      systems: ['coc7', 'sw25'],
      tags: ['horror', 'mystery'],
      minPlayer: 2,
      maxPlayer: 4,
      minPlaytime: 3,
      maxPlaytime: 6,
      is: 'played',
    });

    expect(
      parseSearchQuery(serializeSearchQuery(params, options), options),
    ).toEqual(params);
  });

  it('引用符が必要な名前を往復して元の値に戻せる', () => {
    const params = createParams({
      author: '山田 太郎',
      systems: ['space-system'],
      tags: ['urban-legend', 'comma', 'quote'],
      is: 'fav',
    });

    expect(
      parseSearchQuery(serializeSearchQuery(params, options), options),
    ).toEqual(params);
  });

  it('片側範囲と存在しない名前を往復して元の値に戻せる', () => {
    const params = createParams({
      q: '深い 霧',
      minPlayer: 2,
      maxPlayer: null,
      minPlaytime: null,
      maxPlaytime: 6,
      is: 'unplayed',
      unmatched: ['tags:存在しない', 'systems:Unknown'],
    });

    expect(
      parseSearchQuery(serializeSearchQuery(params, options), options),
    ).toEqual(params);
  });

  it('検索キーに見えるシナリオ名の語を往復しても条件へ変えない', () => {
    const params = createParams({
      q: '深い author:山田 is:fav 霧',
    });

    expect(
      parseSearchQuery(serializeSearchQuery(params, options), options),
    ).toEqual(params);
  });

  it('引用符を含むシナリオ名を往復しても引用符を失わない', () => {
    const params = createParams({
      q: '「Quote "Scenario"」',
    });

    expect(
      parseSearchQuery(serializeSearchQuery(params, options), options),
    ).toEqual(params);
  });
});
