import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ScenarioKeywordSearch } from './ScenarioKeywordSearch';

describe('ScenarioKeywordSearch', () => {
  it(
    '検索欄の下に例を並べず、押すと検索の書き方のヘルプを開く',
    {
      meta: { criteria: ['scenarios.browse.keyword.syntax-examples'] },
    },
    async () => {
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
      expect(screen.queryByText(/author:霧島/)).not.toBeInTheDocument();
      // 入力欄の説明はヘルプの入口を指す
      expect(input).toHaveAccessibleDescription('検索の書き方');

      await user.click(screen.getByRole('button', { name: '検索の書き方' }));

      const dialog = await screen.findByRole('dialog', {
        name: '検索の書き方',
      });
      const rows = within(dialog)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map(({ textContent }) => textContent),
        );
      expect(rows).toContainEqual([
        'tags:ホラー,短編',
        '「ホラー」と「短編」の両方のタグ付き',
      ]);
      expect(rows).toContainEqual(['-tags:ホラー', '「ホラー」のタグなし']);
      expect(rows).toContainEqual(['is:fav', 'お気に入り登録済み']);
    },
  );

  it(
    '書き方の例を押すと、検索を確定せずに検索欄へ入れ、検索欄にフォーカスを移す',
    { meta: { criteria: ['scenarios.browse.keyword.example-fill'] } },
    async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const Search = () => {
        const [value, setValue] = useState('図書館');
        return (
          <ScenarioKeywordSearch
            value={value}
            onChange={setValue}
            onSubmit={onSubmit}
            systems={[]}
            tags={[]}
          />
        );
      };
      render(<Search />);

      await user.click(screen.getByRole('button', { name: '検索の書き方' }));
      await user.click(
        await screen.findByRole('button', { name: 'players:3-4' }),
      );

      const input = screen.getByRole('combobox', { name: 'フリーワード検索' });
      await waitFor(() => expect(input).toHaveFocus());
      expect(input).toHaveValue('players:3-4');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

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

  it(
    '見つからないタグとシステムをステータスとして複数表示する',
    {
      meta: { criteria: ['scenarios.browse.a11y.unknown-name-status'] },
    },
    () => {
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
    },
  );
});
