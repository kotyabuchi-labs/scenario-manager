import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { HistoryFilters } from './HistoryFilters';

import type {
  HistoryFiltersProps,
  HistoryFiltersValue,
} from './HistoryFilters';

const emptyFilters: HistoryFiltersValue = {
  roles: [],
  statuses: [],
  systems: [],
};

const facets = {
  roles: { keeper: 3, player: 2, spectator: 1 },
  statuses: { completed: 6, cancelled: 0 },
  systems: [
    { systemId: 'coc', name: 'クトゥルフ神話TRPG', count: 3 },
    { systemId: 'sw', name: 'ソード・ワールド2.5', count: 2 },
    { systemId: 'insane', name: 'インセイン', count: 1 },
  ],
} satisfies NonNullable<HistoryFiltersProps['facets']>;

const selectionCases = [
  {
    group: '役割',
    choice: /^PL/,
    initial: { ...emptyFilters, roles: ['spectator', 'keeper'] },
    added: { ...emptyFilters, roles: ['keeper', 'player', 'spectator'] },
    removed: { ...emptyFilters, roles: ['keeper', 'spectator'] },
  },
  {
    group: '状態',
    choice: /^完了/,
    initial: { ...emptyFilters, statuses: ['cancelled'] },
    added: { ...emptyFilters, statuses: ['completed', 'cancelled'] },
    removed: { ...emptyFilters, statuses: ['cancelled'] },
  },
  {
    group: 'システム',
    choice: /^ソード・ワールド/,
    initial: { ...emptyFilters, systems: ['insane', 'coc'], roles: ['keeper'] },
    added: {
      ...emptyFilters,
      systems: ['coc', 'sw', 'insane'],
      roles: ['keeper'],
    },
    removed: { ...emptyFilters, systems: ['coc', 'insane'], roles: ['keeper'] },
  },
] satisfies {
  group: string;
  choice: RegExp;
  initial: HistoryFiltersValue;
  added: HistoryFiltersValue;
  removed: HistoryFiltersValue;
}[];

describe('HistoryFilters', () => {
  it.each(
    selectionCases,
  )('$groupの値は選択肢の順で通知され、チェックを外すとその値が抜ける', async ({
    group,
    choice,
    initial,
    added,
    removed,
  }) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <HistoryFilters value={initial} facets={facets} onChange={onChange} />,
    );

    const field = screen.getByRole('group', { name: group });
    const checkbox = within(field).getByRole('checkbox', { name: choice });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith(added);

    rerender(
      <HistoryFilters value={added} facets={facets} onChange={onChange} />,
    );
    expect(checkbox).toBeChecked();
    await user.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith(removed);
  });

  it('数字が表示され、読み上げ用の名前には件の単位が付く', () => {
    render(
      <HistoryFilters
        value={emptyFilters}
        facets={facets}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('checkbox', { name: /^GM\s*3件$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /^中止\s*0件$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('0', { exact: true })).toBeVisible();

    const systems = screen.getByRole('group', { name: 'システム' });
    expect(within(systems).getAllByRole('checkbox')).toEqual([
      within(systems).getByRole('checkbox', {
        name: /^クトゥルフ神話TRPG\s*3件$/,
      }),
      within(systems).getByRole('checkbox', {
        name: /^ソード・ワールド2\.5\s*2件$/,
      }),
      within(systems).getByRole('checkbox', { name: /^インセイン\s*1件$/ }),
    ]);
  });

  it('件数が無い間は役割と状態の未選択のチェックボックスだけを表示する', () => {
    render(<HistoryFilters value={emptyFilters} onChange={vi.fn()} />);

    expect(screen.queryByRole('group', { name: 'システム' })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    for (const name of ['GM', 'PL', '観戦', '完了', '中止']) {
      expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
    }
    expect(screen.queryByText(/^\d+件?$/)).not.toBeInTheDocument();
  });

  it('選択中の条件があるときだけクリアボタンを表示し、すべての条件をクリアする', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <HistoryFilters
        value={emptyFilters}
        facets={facets}
        onChange={onChange}
      />,
    );
    expect(
      screen.queryByRole('button', { name: '条件をクリア' }),
    ).not.toBeInTheDocument();

    rerender(
      <HistoryFilters
        value={{ roles: ['keeper'], statuses: ['completed'], systems: ['coc'] }}
        facets={facets}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: '条件をクリア' }));
    expect(onChange).toHaveBeenCalledWith(emptyFilters);
  });
});
