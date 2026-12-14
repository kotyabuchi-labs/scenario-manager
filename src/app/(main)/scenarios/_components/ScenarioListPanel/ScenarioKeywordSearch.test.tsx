import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ScenarioKeywordSearch } from './ScenarioKeywordSearch';

describe('ScenarioKeywordSearch', () => {
  it('検索欄の下に例を並べず、押すと検索の書き方のヘルプを開く', async () => {
    const user = userEvent.setup();
    render(
      <ScenarioKeywordSearch
        value=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        systems={[]}
        tags={[]}
      />,
    );

    const input = screen.getByRole('combobox', { name: 'フリーワード検索' });
    expect(input).toHaveAttribute(
      'placeholder',
      'シナリオ名・作者・タグで検索',
    );
    expect(screen.queryByText(/author:作者名/)).not.toBeInTheDocument();
    // 入力欄の説明はヘルプの入口を指す
    expect(input).toHaveAccessibleDescription('検索の書き方');

    await user.click(screen.getByRole('button', { name: '検索の書き方' }));

    const dialog = await screen.findByRole('dialog', { name: '検索の書き方' });
    expect(dialog).toHaveTextContent('author:');
    expect(dialog).toHaveTextContent('除外');
  });

  it('Enterで入力内容を確定する', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <ScenarioKeywordSearch
        value="tags:ホラー"
        onChange={vi.fn()}
        onSubmit={onSubmit}
        systems={[]}
        tags={[]}
      />,
    );

    await user.type(
      screen.getByRole('combobox', { name: 'フリーワード検索' }),
      '{Enter}',
    );

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('見つからないタグとシステムをステータスとして複数表示する', () => {
    render(
      <ScenarioKeywordSearch
        value={'tags:"未 登録" systems:不明'}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        systems={[]}
        tags={[]}
        unmatched={['tags:"未 登録"', 'systems:不明']}
      />,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('タグ『未 登録』は見つかりません');
    expect(status).toHaveTextContent('システム『不明』は見つかりません');
  });
});
