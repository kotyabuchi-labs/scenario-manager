import { describe, expect, it } from 'vitest';

import { formatHistoryFilterSummary } from './filterSummary';

import type { HistoryFiltersValue } from '../HistoryFilters';

const defaultFilters: HistoryFiltersValue = {
  roles: [],
  statuses: [],
  systems: [],
};

describe('formatHistoryFilterSummary', () => {
  it('未選択なら役割と状態の既定値を表示する', () => {
    expect(formatHistoryFilterSummary(defaultFilters, [], 'date_desc')).toBe(
      'すべての役割・完了と中止 / 新しい順',
    );
  });

  it('役割・状態・システム名と古い順を要約する', () => {
    expect(
      formatHistoryFilterSummary(
        {
          roles: ['keeper', 'player'],
          statuses: ['completed'],
          systems: ['coc'],
        },
        [{ systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 1 }],
        'date_asc',
      ),
    ).toBe('GM・PL・完了 / クトゥルフ神話TRPG / 古い順');
  });

  it('役割だけ未選択なら既定の役割を補う', () => {
    expect(
      formatHistoryFilterSummary(
        { ...defaultFilters, statuses: ['completed'] },
        [],
        'date_desc',
      ),
    ).toBe('すべての役割・完了 / 新しい順');
  });

  it('状態だけ未選択なら既定の状態を補う', () => {
    expect(
      formatHistoryFilterSummary(
        { ...defaultFilters, roles: ['keeper', 'player'] },
        [],
        'date_desc',
      ),
    ).toBe('GM・PL・完了と中止 / 新しい順');
  });

  it('複数のシステムを並べ、名前が見つからないものはIDで表示する', () => {
    expect(
      formatHistoryFilterSummary(
        {
          roles: ['spectator'],
          statuses: ['completed', 'cancelled'],
          systems: ['coc', 'unknown'],
        },
        [{ systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 1 }],
        'date_desc',
      ),
    ).toBe('観戦・完了・中止 / クトゥルフ神話TRPG・unknown / 新しい順');
  });
});
