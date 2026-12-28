import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SearchField } from './SearchField';

const setup = (initialValue = '') => {
  const onSubmit = vi.fn();
  const Fixture = () => {
    const [value, setValue] = useState(initialValue);
    return (
      <SearchField
        label="一覧を検索"
        placeholder="題名で探す"
        value={value}
        onChange={setValue}
        onSubmit={onSubmit}
      />
    );
  };
  render(<Fixture />);
  return {
    user: userEvent.setup(),
    input: screen.getByRole('searchbox', { name: '一覧を検索' }),
    onSubmit,
  };
};

describe('SearchField', () => {
  it('入力しただけでは確定せず、Enter を押すと確定する', async () => {
    const { user, input, onSubmit } = setup();

    await user.type(input, 'タグ');
    expect(onSubmit).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('入力があるときだけクリアボタンを出し、押すと文字を消して入力欄にフォーカスを移す', async () => {
    const { user, input, onSubmit } = setup('タグ');

    await user.click(screen.getByRole('button', { name: '検索欄をクリア' }));

    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    // 検索の確定は Enter に任せる（クリアだけでは条件を変えない）
    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: '検索欄をクリア' }),
    ).not.toBeInTheDocument();
  });
});
