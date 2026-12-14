import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useQueryStates } from 'nuqs';
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_FEEDBACK_FILTERS,
  searchParamsParsers,
} from '../../searchParams';
import { FeedbackFilters } from './FeedbackFilters';

import type { FeedbackCounts } from '../../interface';

const counts: FeedbackCounts = {
  total: 9,
  byCategory: { BUG: 4, FEATURE: 3, UI_UX: 2, OTHER: 0 },
  byStatus: {
    NEW: 2,
    TRIAGED: 1,
    PLANNED: 1,
    IN_PROGRESS: 1,
    DONE: 3,
    WONT_FIX: 1,
    DUPLICATE: 0,
  },
};

const FiltersWithUrl = ({ showCounts }: { showCounts: boolean }) => {
  const [values, setParams] = useQueryStates(searchParamsParsers);
  return (
    <FeedbackFilters
      values={values}
      counts={showCounts ? counts : null}
      onChange={setParams}
      onClear={() => setParams(DEFAULT_FEEDBACK_FILTERS)}
    />
  );
};

const setup = (searchParams = '', showCounts = true) => {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <FiltersWithUrl showCounts={showCounts} />
    </NuqsTestingAdapter>,
  );
  return { user: userEvent.setup(), onUrlUpdate };
};

describe('FeedbackFilters', () => {
  it('種類の件数、状態の件数、既定の選択を表示する', () => {
    setup();
    const category = within(screen.getByRole('radiogroup', { name: '種類' }));
    expect(category.getAllByRole('radio')).toHaveLength(5);
    expect(
      category.getByRole('radio', { name: /^すべて\s*9件$/ }),
    ).toBeChecked();
    expect(
      category.getByRole('radio', { name: /^不具合\s*4件$/ }),
    ).toBeEnabled();
    expect(
      category.getByRole('radio', { name: /^その他\s*0件$/ }),
    ).toBeEnabled();

    const status = within(screen.getByRole('group', { name: '状態' }));
    expect(status.getAllByRole('checkbox')).toHaveLength(7);
    for (const name of [
      /^新規\s*2件$/,
      /^検討中\s*1件$/,
      /^対応予定\s*1件$/,
      /^対応中\s*1件$/,
    ]) {
      expect(status.getByRole('checkbox', { name })).toBeChecked();
    }
    for (const name of [/^完了\s*3件$/, /^対応しない\s*1件$/, /^重複\s*0件$/]) {
      expect(status.getByRole('checkbox', { name })).not.toBeChecked();
    }
    expect(screen.getByText('9')).toBeVisible();
    expect(screen.getByText('4')).toBeVisible();
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('種類を切り替えても自分の投稿だけを絞り込める', async () => {
    const { user, onUrlUpdate } = setup();
    await user.click(screen.getByRole('radio', { name: /不具合/ }));
    await user.click(screen.getByRole('switch', { name: '自分の投稿だけ' }));
    await user.click(screen.getByRole('radio', { name: /機能要望/ }));

    const newCategory = screen.getByRole('radio', { name: /機能要望/ });
    expect(newCategory).toBeChecked();
    expect(screen.getByRole('radio', { name: /不具合/ })).not.toBeChecked();
    expect(
      screen.getByRole('switch', { name: '自分の投稿だけ' }),
    ).toBeChecked();
    await waitFor(() => {
      const url = onUrlUpdate.mock.lastCall?.[0].searchParams;
      expect(url?.get('category')).toBe('FEATURE');
      expect(url?.get('mine')).toBe('true');
    });
  });

  it('状態のチェックを独立して切り替える', async () => {
    const { user, onUrlUpdate } = setup();
    const fresh = screen.getByRole('checkbox', { name: /新規/ });
    const done = screen.getByRole('checkbox', { name: /完了/ });
    await user.click(fresh);
    await user.click(done);

    expect(fresh).not.toBeChecked();
    expect(done).toBeChecked();
    await waitFor(() =>
      expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('statuses')).toBe(
        'TRIAGED,PLANNED,IN_PROGRESS,DONE',
      ),
    );
  });

  it('条件をクリアすると種類・状態・自分の投稿・検索語が既定に戻る', async () => {
    const { user, onUrlUpdate } = setup(
      '?category=UI_UX&statuses=&mine=true&q=スマホ&sort=newest',
    );
    const clear = screen.getByRole('button', { name: '条件をクリア' });
    await user.click(clear);

    expect(clear).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /すべて/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /新規/ })).toBeChecked();
    expect(
      screen.getByRole('switch', { name: '自分の投稿だけ' }),
    ).not.toBeChecked();
    await waitFor(() => {
      const url = onUrlUpdate.mock.lastCall?.[0].searchParams;
      expect(url?.toString()).toBe('sort=newest');
    });
  });

  it('件数を取得できなくても各条件を操作できる', () => {
    setup('', false);
    expect(screen.getByRole('radio', { name: 'すべて' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '新規' })).toBeChecked();
    expect(screen.queryByText('9')).not.toBeInTheDocument();
  });
});
