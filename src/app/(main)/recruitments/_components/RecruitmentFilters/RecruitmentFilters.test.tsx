import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { createScenarioSystem } from '../../../sessions/__mocks__/sessionMocks';
import { RecruitmentFilters } from './RecruitmentFilters';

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

const setup = (
  values = defaultValues,
  acceptsChange = true,
  isLoggedIn = false,
) => {
  const user = userEvent.setup();
  const onChange = vi.fn<(next: SearchFormValues) => boolean>(
    () => acceptsChange,
  );
  const onClear = vi.fn<() => void>();
  const panel = (currentValues: SearchFormValues) => (
    <RecruitmentFilters
      systems={systems}
      isLoggedIn={isLoggedIn}
      values={currentValues}
      onChange={onChange}
      onClear={onClear}
    />
  );
  const { rerender } = render(panel(values));

  return {
    user,
    onChange,
    onClear,
    updateValues: (next: SearchFormValues) => rerender(panel(next)),
  };
};

describe('RecruitmentFilters', () => {
  it('絞り込みの各項目と補足を表示し、既定では両方の状態を選ぶ', () => {
    setup();
    const panel = within(screen.getByRole('region', { name: '絞り込み' }));
    expect(
      panel.getByRole('heading', { level: 2, name: '絞り込み' }),
    ).toBeVisible();
    expect(
      panel.getByRole('searchbox', { name: 'キーワード' }),
    ).toHaveAttribute('placeholder', 'セッション名・募集文・シナリオ名');

    const phases = within(panel.getByRole('group', { name: '状態' }));
    expect(phases.getAllByRole('checkbox')).toHaveLength(2);
    expect(phases.getByRole('checkbox', { name: /募集中/ })).toBeChecked();
    expect(phases.getByRole('checkbox', { name: /準備中/ })).toBeChecked();
    expect(phases.getByText('参加を申請できる')).toBeVisible();
    expect(phases.getByText('募集を締め切り、準備中')).toBeVisible();

    const systemsGroup = within(
      panel.getByRole('group', { name: 'ゲームシステム' }),
    );
    expect(
      systemsGroup.getByRole('button', { name: 'クトゥルフ神話TRPG' }),
    ).toHaveAttribute('aria-pressed', 'false');

    const dates = within(panel.getByRole('group', { name: '開催日' }));
    expect(dates.getByRole('textbox', { name: /開催日の開始/ })).toBeVisible();
    expect(dates.getByRole('textbox', { name: /開催日の終了/ })).toBeVisible();
    expect(
      dates.getByText('日程が未定の募集は、開催日を指定すると外れます'),
    ).toBeVisible();
    expect(
      panel.queryByRole('button', { name: '条件をクリア' }),
    ).not.toBeInTheDocument();
  });

  it('ログイン済みなら「フォロー中の主催者」を選んだ時点で反映し、もう一度押すと外す', async () => {
    const { user, onChange } = setup(defaultValues, true, true);
    const following = within(
      screen.getByRole('group', { name: '主催者' }),
    ).getByRole('checkbox', { name: 'フォロー中の主催者' });
    expect(following).not.toBeChecked();

    await user.click(following);
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(1, {
        ...defaultValues,
        following: true,
      }),
    );
    expect(following).toBeChecked();

    await user.click(following);
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(2, defaultValues),
    );
  });

  it('チップを押した時点でゲームシステムを追加し、再度押すと外す', async () => {
    const { user, onChange } = setup();
    const system = screen.getByRole('button', { name: 'クトゥルフ神話TRPG' });

    await user.click(system);
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(1, {
        ...defaultValues,
        systems: ['coc'],
      }),
    );
    expect(system).toHaveAttribute('aria-pressed', 'true');

    await user.click(system);
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(2, defaultValues),
    );
    expect(system).toHaveAttribute('aria-pressed', 'false');
  });

  it('状態を外した時点で残りの状態を反映し、両方外すと未選択にする', async () => {
    const { user, onChange } = setup();
    const recruiting = screen.getByRole('checkbox', { name: /募集中/ });

    await user.click(recruiting);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        ...defaultValues,
        phases: ['PREPARATION'],
        following: false,
      }),
    );
    expect(recruiting).not.toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: /準備中/ }));
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(2, {
        ...defaultValues,
        phases: [],
        following: false,
      }),
    );
  });

  it('入力中のキーワードを保持し、Enterを押した時点で確定する', async () => {
    const { user, onChange, updateValues } = setup();
    const keyword = screen.getByRole('searchbox', { name: 'キーワード' });

    await user.type(keyword, '月蝕の灯台守');
    expect(onChange).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'クトゥルフ神話TRPG' }),
    );
    const selectedValues = { ...defaultValues, systems: ['coc'] };
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(1, selectedValues),
    );
    updateValues(selectedValues);
    expect(keyword).toHaveValue('月蝕の灯台守');

    await user.click(keyword);
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(onChange).toHaveBeenNthCalledWith(2, {
        ...selectedValues,
        q: '月蝕の灯台守',
      }),
    );
  });

  it('書きかけのキーワードが長すぎても、ほかの条件は反映できる', async () => {
    const { user, onChange } = setup();
    const keyword = screen.getByRole('searchbox', { name: 'キーワード' });
    fireEvent.change(keyword, { target: { value: 'あ'.repeat(201) } });

    await user.click(
      screen.getByRole('button', { name: 'クトゥルフ神話TRPG' }),
    );

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        ...defaultValues,
        systems: ['coc'],
      }),
    );
    expect(keyword).toHaveValue('あ'.repeat(201));
    expect(keyword).toBeValid();
  });

  it('条件の反映が拒否されたときに選択とキーワードを元へ戻す', async () => {
    const values = { ...defaultValues, q: '月蝕' };
    const { user, onChange } = setup(values, false);
    const system = screen.getByRole('button', { name: 'クトゥルフ神話TRPG' });
    const keyword = screen.getByRole('searchbox', { name: 'キーワード' });

    await user.click(system);
    await waitFor(() => {
      expect(onChange).toHaveBeenNthCalledWith(1, {
        ...values,
        systems: ['coc'],
      });
      expect(system).toHaveAttribute('aria-pressed', 'false');
    });

    await user.clear(keyword);
    await user.type(keyword, '灯台守{Enter}');
    await waitFor(() => {
      expect(onChange).toHaveBeenNthCalledWith(2, { ...values, q: '灯台守' });
      expect(keyword).toHaveValue('月蝕');
    });
  });

  it('選んだ開催日を、検索 API が受け取る YYYY-MM-DD の形で反映する', async () => {
    const { user, onChange } = setup();
    const dateFrom = screen.getByRole('textbox', { name: /開催日の開始/ });

    await user.type(dateFrom, '2026/12/20');
    await user.tab();

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        ...defaultValues,
        dateFrom: '2026-12-20',
      }),
    );
    expect(dateFrom).toHaveValue('2026/12/20');
  });

  it('終了日だけが残った場合は範囲エラーを表示し、両方を外すと反映する', async () => {
    const { user, onChange } = setup({
      ...defaultValues,
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
    });
    const dates = within(screen.getByRole('group', { name: '開催日' }));
    const clearButtons = dates.getAllByRole('button', {
      name: /clear|クリア/i,
    });
    expect(clearButtons).toHaveLength(2);
    const [clearFrom, clearTo] = clearButtons;
    if (!clearFrom || !clearTo) {
      throw new Error('開始日と終了日のクリアボタンが必要です');
    }

    await user.click(clearFrom);
    expect(
      await screen.findByText('開催日の範囲が正しくありません'),
    ).toBeVisible();
    expect(onChange).not.toHaveBeenCalled();

    await user.click(clearTo);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(defaultValues));
    expect(
      screen.queryByText('開催日の範囲が正しくありません'),
    ).not.toBeInTheDocument();
  });

  it('条件をクリアすると検索語・状態・ゲームシステム・開催日を既定へ戻す', async () => {
    const { user, onChange, onClear } = setup({
      q: '灯台守',
      phases: ['PREPARATION'],
      following: false,
      systems: ['emo'],
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
    });

    expect(screen.getByRole('textbox', { name: /開催日の開始/ })).toHaveValue(
      '2026/12/01',
    );
    expect(screen.getByRole('textbox', { name: /開催日の終了/ })).toHaveValue(
      '2026/12/15',
    );

    await user.click(screen.getByRole('button', { name: '条件をクリア' }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('searchbox', { name: 'キーワード' })).toHaveValue(
      '',
    );
    expect(screen.getByRole('checkbox', { name: /募集中/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /準備中/ })).toBeChecked();
    expect(
      screen.getByRole('button', { name: 'エモクロアTRPG' }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('textbox', { name: /開催日の開始/ })).toHaveValue(
      '',
    );
    expect(screen.getByRole('textbox', { name: /開催日の終了/ })).toHaveValue(
      '',
    );
    expect(
      screen.queryByRole('button', { name: '条件をクリア' }),
    ).not.toBeInTheDocument();
  });
});
