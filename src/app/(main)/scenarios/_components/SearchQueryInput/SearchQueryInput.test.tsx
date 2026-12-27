import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_FILTER } from '../../searchParams';
import { useSearchQueryText } from '../useSearchQueryText';
import { SearchQueryInput } from './SearchQueryInput';

import { describeElement } from '@/components/blocks/FeedbackModal/elementPicker/describeElement';

const tags = [
  { tagId: 'horror', name: 'ホラー' },
  { tagId: 'mystery', name: '推理' },
];
const systems = [{ systemId: 'coc', name: 'クトゥルフ神話TRPG' }];

const setup = (initialValue = '') => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();

  const Fixture = () => {
    const [value, setValue] = useState(initialValue);

    return (
      <>
        <SearchQueryInput
          value={value}
          onChange={setValue}
          onSubmit={onSubmit}
          tags={tags}
          systems={systems}
          describedBy="syntax"
        />
        <p id="syntax">検索構文の例</p>
        <button type="button">次の操作</button>
      </>
    );
  };

  const view = render(<Fixture />);
  const input = screen.getByRole<HTMLInputElement>('combobox', {
    name: 'フリーワード検索',
  });
  return { ...view, input, user, onSubmit };
};

const getSelected = () => screen.getByRole('option', { selected: true });

describe('SearchQueryInput', () => {
  it(
    '入力があるときだけクリアボタンを出し、押すと文字を消して入力欄にフォーカスを移す',
    {
      meta: { criteria: ['scenarios.browse.a11y.clear-keeps-focus'] },
    },
    async () => {
      const { input, user, onSubmit } = setup('tags:ホラー');
      const clear = screen.getByRole('button', { name: '検索欄をクリア' });

      // キーボードでボタンに移ってから押しても、入力欄に移る
      clear.focus();
      await user.keyboard('{Enter}');

      expect(input).toHaveValue('');
      expect(input).toHaveFocus();
      // 検索の確定は Enter に任せる（クリアだけでは条件を変えない）
      expect(onSubmit).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('button', { name: '検索欄をクリア' }),
      ).not.toBeInTheDocument();
    },
  );

  it('上下キーで候補を循環し、Tab で選択中のキーを補完する', async () => {
    const { input, user } = setup();
    await user.type(input, 's');

    expect(input).toHaveAccessibleDescription('検索構文の例');
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute(
      'aria-controls',
      screen.getByRole('listbox').id,
    );
    expect(input).toHaveAttribute('aria-activedescendant', getSelected().id);
    expect(getSelected()).toHaveTextContent('system:');

    await user.keyboard('{ArrowUp}{ArrowDown}{Tab}');
    expect(input).toHaveValue('system:');
    expect(input.selectionStart).toBe('system:'.length);
    expect(getSelected()).toHaveTextContent('クトゥルフ神話TRPG');
    expect(input).toHaveFocus();
  });

  it(
    '複数候補の先頭から上で末尾へ、末尾から下で先頭へ移る',
    {
      meta: { criteria: ['scenarios.browse.a11y.completion-arrows'] },
    },
    async () => {
      const { input, user } = setup();
      await user.type(input, 'is:');
      expect(getSelected()).toHaveTextContent('お気に入り');
      await user.keyboard('{ArrowUp}');
      expect(getSelected()).toHaveTextContent('未プレイ');
      expect(input).toHaveAttribute('aria-activedescendant', getSelected().id);
      await user.keyboard('{ArrowDown}');
      expect(getSelected()).toHaveTextContent('お気に入り');
      await user.keyboard('{ArrowDown}');
      expect(getSelected()).toHaveTextContent('プレイ済み');
      await user.keyboard('{ArrowUp}');
      expect(getSelected()).toHaveTextContent('お気に入り');
    },
  );

  it('キーから値へ候補をつなぎ、1回目のEnterで値を補完し、2回目で検索する', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'ta');
    await user.tab();
    expect(input).toHaveValue('tags:');
    expect(screen.getByRole('listbox')).toBeVisible();
    await user.keyboard('ホ');
    expect(screen.getByText('ホ', { selector: 'mark' })).toBeVisible();
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('tags:ホラー ');
    expect(input.selectionStart).toBe('tags:ホラー '.length);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('キーの候補が出ていても Enter は補完せずに検索する（Tab だけで補完する）', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'time');
    expect(getSelected()).toHaveTextContent('time:');
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('time');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('書き終えた値では長い名前の候補を出したまま、Enter は補完せずに検索する', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'is:played');
    expect(getSelected()).toHaveTextContent('unplayed');
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('is:played');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('書き終えた値でも Tab なら選択中の長い名前に補完する', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'is:played');
    await user.keyboard('{Tab}');
    expect(input).toHaveValue('is:unplayed ');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it(
    '入力した語に合うキーと、タグ・システム・分類の名前を候補に出し、Tab で選んだ候補を補完する',
    {
      meta: { criteria: ['scenarios.browse.keyword.completion'] },
    },
    async () => {
      const { input, user } = setup();
      for (const { text, label, completed } of [
        { text: 'pl', label: 'players:', completed: 'players:' },
        { text: '霧 tags:推', label: '推理', completed: '霧 tags:推理 ' },
        {
          text: 'system:クト',
          label: 'クトゥルフ神話TRPG',
          completed: 'system:クトゥルフ神話TRPG ',
        },
        { text: 'is:fa', label: 'fav', completed: 'is:fav ' },
      ]) {
        await user.clear(input);
        await user.type(input, text);
        expect(
          screen.getAllByRole('option').map((item) => item.ariaLabel),
        ).toEqual([label]);
        await user.keyboard('{Tab}');
        expect(input).toHaveValue(completed);
      }

      // 選び直した候補で補完する
      await user.clear(input);
      await user.type(input, 'tags:');
      await user.keyboard('{ArrowDown}{Tab}');
      expect(input).toHaveValue('tags:推理 ');

      // カーソルの後ろの語ではなく、カーソルの位置の語に合う候補を出す
      await user.clear(input);
      await user.type(input, 'tags:ホ is:fav');
      await user.keyboard('{ArrowLeft>7/}');
      expect(getSelected()).toHaveAccessibleName('ホラー');
    },
  );

  it(
    'Escape と blur で閉じ、候補が閉じていれば Tab はフォーカスを移す',
    {
      meta: { criteria: ['scenarios.browse.a11y.completion-escape'] },
    },
    async () => {
      const { input, user, onSubmit } = setup();
      await user.type(input, 'is:');
      const listId = screen.getByRole('listbox').id;
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(input).toHaveAttribute('aria-controls', listId);
      expect(input).not.toHaveAttribute('aria-activedescendant');
      expect(input).toHaveValue('is:');
      expect(onSubmit).not.toHaveBeenCalled();
      // 入力があるので、入力欄の次はクリアボタン、その次が外の操作
      await user.tab();
      expect(
        screen.getByRole('button', { name: '検索欄をクリア' }),
      ).toHaveFocus();
      await user.tab();
      const next = screen.getByRole('button', { name: '次の操作' });
      expect(next).toHaveFocus();

      await user.click(input);
      await user.keyboard('p');
      expect(screen.getByRole('listbox')).toBeVisible();
      await user.click(next);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    },
  );

  it(
    'IME 変換中のキーは横取りせず、候補と検索に適用しない',
    {
      meta: { criteria: ['scenarios.browse.a11y.completion-ime'] },
    },
    async () => {
      const { input, user, onSubmit } = setup();
      await user.type(input, 'is:');
      fireEvent.compositionStart(input);
      for (const key of ['ArrowDown', 'ArrowUp', 'Tab', 'Enter', 'Escape']) {
        expect(fireEvent.keyDown(input, { key, isComposing: true })).toBe(true);
        expect(getSelected()).toHaveTextContent('お気に入り');
      }
      fireEvent.submit(input.closest('form') ?? input);
      expect(input).toHaveValue('is:');
      expect(onSubmit).not.toHaveBeenCalled();
      fireEvent.compositionEnd(input);
      expect(getSelected()).toHaveTextContent('お気に入り');
    },
  );

  it('マウスで候補を選んでも入力欄のフォーカスを保つ', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'tags:');
    await user.click(screen.getByRole('option', { name: '推理' }));
    expect(input).toHaveFocus();
    expect(input).toHaveValue('tags:推理 ');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('カーソル移動で文中の語を補完し、後続の語を保つ', async () => {
    const { input, user } = setup('タグ tags:ﾎラア author:山田');
    await user.click(input);
    act(() => {
      fireEvent.keyDown(input, { key: 'ArrowLeft' });
      input.setSelectionRange('タグ tags:ﾎ'.length, 'タグ tags:ﾎ'.length);
      fireEvent.keyUp(input, { key: 'ArrowLeft' });
    });
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('タグ tags:ホラー author:山田');
    expect(input.selectionStart).toBe('タグ tags:ホラー '.length);
  });

  it('Tabで入力欄にフォーカスしただけでは候補を開かない', async () => {
    const { input, user } = setup('is:');
    await user.tab();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.click(input);
    expect(screen.getByRole('listbox')).toBeVisible();
  });

  it('既知の値を入力し終えたら1回のEnterで検索する', async () => {
    const { input, user, onSubmit } = setup();
    await user.type(input, 'is:fav');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('is:fav の確定後は候補を閉じたままにし、追記した1文字で開く', async () => {
    const user = userEvent.setup();
    const Fixture = () => {
      const [committed, setCommitted] = useState(DEFAULT_FILTER);
      const query = useSearchQueryText({
        committed,
        systems,
        tags,
        commitWith: (next) => {
          setCommitted(next);
          return true;
        },
      });

      return (
        <SearchQueryInput
          value={query.value}
          onChange={query.setValue}
          onSubmit={query.submit}
          systems={systems}
          tags={tags}
          describedBy="syntax"
        />
      );
    };
    render(<Fixture />);
    const input = screen.getByRole('combobox', { name: 'フリーワード検索' });

    await user.type(input, 'is:fav');
    expect(input).toHaveValue('is:fav');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(input).toHaveValue('is:fav ');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.keyboard('t');
    expect(input).toHaveValue('is:fav t');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('option', { name: 'tags:' })).toBeVisible();
  });

  it('フォーカス中に外から条件を書き戻しても候補を自動で開かない', async () => {
    const user = userEvent.setup();
    const props = {
      onChange: vi.fn(),
      onSubmit: vi.fn(),
      tags,
      systems,
      describedBy: 'syntax',
    };
    const { rerender } = render(<SearchQueryInput {...props} value="is:p" />);
    const input = screen.getByRole('combobox', { name: 'フリーワード検索' });
    await user.click(input);
    expect(screen.getByRole('listbox')).toBeVisible();

    rerender(<SearchQueryInput {...props} value="is:fav " />);
    expect(input).toHaveAttribute('aria-expanded', 'false');
    rerender(<SearchQueryInput {...props} value="is:p" />);
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('写しに元の空白を保ち、入力欄の横スクロールを同期する', () => {
    const value = '深海  tags:ホラー tags:未登録';
    const { input, container } = setup(value);
    const mirror = container.querySelector<HTMLElement>(
      '[aria-hidden="true"]:not(svg):not(span)',
    );
    expect(mirror).toHaveTextContent(value, { normalizeWhitespace: false });
    input.scrollLeft = 42;
    fireEvent.scroll(input);
    expect(mirror?.scrollLeft).toBe(42);
  });

  it(
    'フィードバックに添える要素の文言に、写しに出した検索語を入れない',
    {
      meta: {
        criteria: ['feedback.element.privacy.no-input-values#scenario-search'],
      },
    },
    () => {
      const { container } = setup('深海 tags:ホラー');
      expect(describeElement(container).label).toBe(
        'Enter で検索 検索構文の例 次の操作',
      );
    },
  );
});
