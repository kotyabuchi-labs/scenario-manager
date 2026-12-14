import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTER } from '../../../searchParams';
import { getActiveFilterChips } from '../activeFilters';

import type { FilterParams } from '../../../searchParams';

const empty: FilterParams = DEFAULT_FILTER;

const systems = [
  { systemId: 'coc7', name: 'クトゥルフ神話TRPG' },
  { systemId: 'emo', name: 'エモクロアTRPG' },
];
const tags = [{ tagId: 't1', name: 'クローズド' }];

describe('getActiveFilterChips', () => {
  it('条件がなければチップを作らない（キーワードもチップにしない）', () => {
    expect(getActiveFilterChips({ ...empty, q: '海' }, systems, tags)).toEqual(
      [],
    );
  });

  it('システム・タグ・人数・時間の順に表示名のチップを作る', () => {
    const chips = getActiveFilterChips(
      {
        ...empty,
        systems: ['coc7', 'emo'],
        tags: ['t1'],
        minPlayer: 2,
        maxPlayer: 4,
        minPlaytime: 3,
        maxPlaytime: 6,
      },
      systems,
      tags,
    );
    expect(chips.map((chip) => chip.label)).toEqual([
      'クトゥルフ神話TRPG',
      'エモクロアTRPG',
      'クローズド',
      '2〜4人',
      '3〜6時間',
    ]);
  });

  it('片側だけの範囲も読める表記にする', () => {
    const chips = getActiveFilterChips(
      { ...empty, minPlayer: 3, maxPlaytime: 2 },
      systems,
      tags,
    );
    expect(chips.map((chip) => chip.label)).toEqual(['3人〜', '〜2時間']);
  });

  it('チップの patch はその条件だけを外す', () => {
    const chips = getActiveFilterChips(
      { ...empty, systems: ['coc7', 'emo'], minPlayer: 2, maxPlayer: 4 },
      systems,
      tags,
    );
    expect(chips[0]?.patch).toEqual({ systems: ['emo'] });
    expect(chips[2]?.patch).toEqual({ minPlayer: null, maxPlayer: null });
  });

  it('一覧にないIDはIDのまま表示する', () => {
    const chips = getActiveFilterChips(
      { ...empty, systems: ['unknown'] },
      systems,
      tags,
    );
    expect(chips[0]?.label).toBe('unknown');
  });

  it('作者と分類を利用者向けの表示名でチップにする', () => {
    const chips = getActiveFilterChips(
      { ...empty, author: '山田太郎', is: 'fav' },
      systems,
      tags,
    );

    expect(chips.map((chip) => chip.label)).toEqual([
      '作者：山田太郎',
      'お気に入り',
    ]);
    expect(chips.map((chip) => chip.patch)).toEqual([
      { author: '' },
      { is: null },
    ]);
  });

  it.each([
    ['played', 'プレイ済み'],
    ['unplayed', '未プレイ'],
  ] as const)('分類 %s を「%s」と表示する', (category, label) => {
    const chips = getActiveFilterChips(
      { ...empty, is: category },
      systems,
      tags,
    );

    expect(chips[0]?.label).toBe(label);
    expect(chips[0]?.patch).toEqual({ is: null });
  });

  it('見つからないタグとシステムを個別のチップにする（「見つかりません」は検索欄の下で伝える）', () => {
    const chips = getActiveFilterChips(
      {
        ...empty,
        unmatched: ['tags:"海 \\"外\\""', 'systems:"未知 システム"'],
      },
      systems,
      tags,
    );

    expect(chips.map((chip) => chip.label)).toEqual([
      'タグ『海 "外"』',
      'システム『未知 システム』',
    ]);
    expect(chips.map((chip) => chip.patch)).toEqual([
      { unmatched: ['systems:"未知 システム"'] },
      { unmatched: ['tags:"海 \\"外\\""'] },
    ]);
  });
});
