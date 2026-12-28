import { describe, expect, it } from 'vitest';

import { createScenarioSystem } from '../../../sessions/__mocks__/sessionMocks';
import { getRecruitmentFilterChips, removeChip } from './activeFilters';

import type { SearchFormValues } from './schema';

const systems = [
  createScenarioSystem({ systemId: 'coc', name: 'クトゥルフ神話TRPG' }),
  createScenarioSystem({ systemId: 'emo', name: 'エモクロアTRPG' }),
];

const defaultValues: SearchFormValues = {
  systems: [],
  phases: ['RECRUITING', 'PREPARATION'],
  following: false,
  dateFrom: '',
  dateTo: '',
  q: '',
};

const activeValues: SearchFormValues = {
  systems: ['coc', 'emo'],
  phases: ['RECRUITING'],
  following: true,
  dateFrom: '2026-12-01',
  dateTo: '2026-12-15',
  q: '月蝕',
};

describe('getRecruitmentFilterChips', () => {
  it('既定の状態にはチップを出さない', () => {
    expect(getRecruitmentFilterChips(defaultValues, systems)).toEqual([]);
  });

  it('適用中の条件に項目順で安定したキーとラベルを付ける', () => {
    const chips = getRecruitmentFilterChips(activeValues, systems);
    expect(chips.map(({ key, label }) => ({ key, label }))).toEqual([
      { key: 'q', label: '月蝕' },
      { key: 'phases', label: '募集中' },
      { key: 'following', label: 'フォロー中の主催者' },
      { key: 'system:coc', label: 'クトゥルフ神話TRPG' },
      { key: 'system:emo', label: 'エモクロアTRPG' },
      { key: 'date', label: '2026-12-01から2026-12-15まで' },
    ]);
  });

  it('状態を両方外した場合も解除できる条件として表示する', () => {
    const chips = getRecruitmentFilterChips(
      { ...defaultValues, phases: [] },
      systems,
    );
    expect(chips).toMatchObject([{ key: 'phases', label: '状態の選択なし' }]);
  });

  it('開催日の開始日のみ指定した場合は開始日で表示する', () => {
    const chips = getRecruitmentFilterChips(
      { ...defaultValues, dateFrom: '2026-12-01' },
      systems,
    );
    expect(chips).toMatchObject([{ key: 'date', label: '2026-12-01から' }]);
  });

  it('取得したゲームシステムにないIDも解除できるように表示する', () => {
    const chips = getRecruitmentFilterChips(
      { ...defaultValues, systems: ['unknown'] },
      systems,
    );
    expect(chips).toMatchObject([{ key: 'system:unknown', label: 'unknown' }]);
  });
});

describe('removeChip', () => {
  it('対象の条件だけを外し、渡した条件を書き換えない', () => {
    const chips = getRecruitmentFilterChips(activeValues, systems);
    const results = chips.map((chip) => removeChip(activeValues, chip));

    expect(results).toEqual([
      { ...activeValues, q: '' },
      { ...activeValues, phases: defaultValues.phases },
      { ...activeValues, following: false },
      { ...activeValues, systems: ['emo'] },
      { ...activeValues, systems: ['coc'] },
      { ...activeValues, dateFrom: '', dateTo: '' },
    ]);
    expect(activeValues).toEqual({
      q: '月蝕',
      phases: ['RECRUITING'],
      following: true,
      systems: ['coc', 'emo'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
    });
  });
});
