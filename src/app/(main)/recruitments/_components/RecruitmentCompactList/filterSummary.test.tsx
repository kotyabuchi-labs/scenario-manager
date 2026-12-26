import { describe, expect, it } from 'vitest';

import { formatFilterSummary } from './filterSummary';

import type { SearchFormValues } from '../RecruitmentFilters/schema';

const defaultValues: SearchFormValues = {
  q: '',
  systems: [],
  phases: ['RECRUITING', 'PREPARATION'],
  dateFrom: '',
  dateTo: '',
  following: false,
};

describe('formatFilterSummary', () => {
  it('既定の状態と開催日順を表示する', () => {
    expect(formatFilterSummary(defaultValues, [], 'date_asc')).toBe(
      '募集中・準備中 / 開催日順',
    );
  });

  it('開始日だけを指定した開催日の条件を月日で表示する', () => {
    expect(
      formatFilterSummary(
        { ...defaultValues, dateFrom: '2026-12-01' },
        [],
        'date_asc',
      ),
    ).toBe('募集中・準備中 / 12月1日から / 開催日順');
  });

  it('状態、キーワード、主催者、システム、開催日の範囲、並び順を要約する', () => {
    expect(
      formatFilterSummary(
        {
          phases: ['RECRUITING'],
          q: '灯台',
          systems: ['coc', 'emo'],
          dateFrom: '2026-12-01',
          dateTo: '2026-12-20',
          following: true,
        },
        [
          { systemId: 'coc', name: 'クトゥルフ神話TRPG' },
          { systemId: 'emo', name: 'エモクロアTRPG' },
        ],
        'created_desc',
      ),
    ).toBe(
      '募集中 / 灯台 / フォロー中の主催者 / クトゥルフ神話TRPG・エモクロアTRPG / 12月1日から12月20日まで / 新着順',
    );
  });

  it('状態が未選択でも表示し、名前が見つからないシステムはIDで表示する', () => {
    expect(
      formatFilterSummary(
        { ...defaultValues, phases: [], systems: ['unknown'] },
        [],
        'seats_desc',
      ),
    ).toBe('状態の選択なし / unknown / 残り席順');
  });
});
