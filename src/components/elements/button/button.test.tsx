import { composeStories } from '@storybook/react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';
import * as stories from './button.stories';

import { button as buttonRecipe } from '@/styles/recipes/button';

// StorybookのStoryからテスト用コンポーネントを生成
const { Default } = composeStories(stories);

describe('Button', () => {
  describe('レンダリング', () => {
    // BTN-01: 必須Propsのみで正しくレンダリングされる
    it('Storyのデフォルト状態でレンダリングできる', () => {
      render(<Default />);
      expect(
        screen.getByRole('button', { name: 'Button' }),
      ).toBeInTheDocument();
    });

    // BTN-02: variant="solid"が正しく表示される
    it('variant="solid"がレンダリングできる', () => {
      render(<Default variant="solid" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-03: variant="subtle"が正しく表示される
    it('variant="subtle"がレンダリングできる', () => {
      render(<Default variant="subtle" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-04: variant="ghost"が正しく表示される
    it('variant="ghost"がレンダリングできる', () => {
      render(<Default variant="ghost" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-05: variant="outline"が正しく表示される
    it('variant="outline"がレンダリングできる', () => {
      render(<Default variant="outline" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-06: status="primary"が正しく表示される
    it('status="primary"がレンダリングできる', () => {
      render(<Default status="primary" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it('status="secondary"がレンダリングできる', () => {
      render(<Default variant="outline" status="secondary" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-07: status="danger"が正しく表示される
    it('status="danger"がレンダリングできる', () => {
      render(<Default status="danger" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it.each([
      'xs',
      'sm',
      'md',
      'lg',
    ] as const)('size="%s" の高さと角丸を適用する', (size) => {
      const controlToken = `control.${size}`;
      render(<Default size={size} />);
      expect(screen.getByRole('button')).toHaveClass(`button--size_${size}`);
      expect(buttonRecipe.variants?.size?.[size]).toMatchObject({
        h: controlToken,
        minW: controlToken,
        borderRadius: size === 'xs' ? 'xl' : controlToken,
      });
    });

    it('subtle secondary の展開中はホバー中も primary の線を使う', () => {
      render(<Default variant="subtle" status="secondary" aria-expanded />);

      const control = screen.getByRole('button', {
        name: 'Button',
        expanded: true,
      });
      expect(control).toHaveClass('bg_bg.tint', 'expanded:bd-c_border.primary');
      expect(buttonRecipe.compoundVariants).toContainEqual(
        expect.objectContaining({
          variant: 'subtle',
          status: 'secondary',
          css: expect.objectContaining({
            _hover: {
              '&:not([disabled],[aria-disabled=true])': {
                bg: 'bg.card',
                borderColor: 'border.subtle',
                _expanded: { borderColor: 'border.primary' },
              },
            },
          }),
        }),
      );
    });

    // BTN-11: propsでvariantを変更できる
    it('propsでvariantを変更できる', () => {
      const { rerender } = render(<Default variant="subtle" />);
      expect(screen.getByRole('button')).toBeInTheDocument();

      rerender(<Default variant="ghost" />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });
  });

  describe('インタラクション', () => {
    // BTN-12: クリック時にonClickが呼ばれる
    it('クリックイベントが発火する', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();

      render(<Default onClick={handleClick} />);

      await user.click(screen.getByRole('button'));
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    // BTN-13: disabled時はonClickが呼ばれない
    it('disabled状態ではクリックできない', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();

      render(<Default disabled onClick={handleClick} />);

      const button = screen.getByRole('button');
      expect(button).toBeDisabled();

      await user.click(button);
      expect(handleClick).not.toHaveBeenCalled();
    });

    // BTN-14: loading時はクリック処理とフォーム送信を止める
    it('loading状態ではクリックとEnterでフォームを送信できない', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();
      const handleSubmit = vi.fn();

      render(
        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          <Button type="submit" loading onClick={handleClick}>
            保存
          </Button>
        </form>,
      );

      const button = screen.getByRole('button');
      await user.click(button);
      await user.keyboard('{Enter}');

      expect(handleClick).not.toHaveBeenCalled();
      expect(handleSubmit).not.toHaveBeenCalled();
    });

    it('asChildでもloading状態では子要素のクリック処理と遷移を止める', () => {
      const handleClick = vi.fn();
      const handleLinkClick = vi.fn();
      const content = (loading: boolean) => (
        <Button asChild loading={loading} onClick={handleClick}>
          <a href="https://example.com/next-page" onClick={handleLinkClick}>
            次のページ
          </a>
        </Button>
      );
      const { rerender } = render(content(false));
      const link = screen.getByRole('link', { name: '次のページ' });
      link.focus();
      rerender(content(true));

      expect(link).toHaveAttribute('aria-disabled', 'true');
      expect(link).not.toHaveAttribute('disabled');
      expect(link).toHaveFocus();
      expect(fireEvent.click(link)).toBe(false);
      expect(handleClick).not.toHaveBeenCalled();
      expect(handleLinkClick).not.toHaveBeenCalled();
    });

    // BTN-15: Enterキーでクリックできる
    it('Enterキーでクリックできる', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();

      render(<Default onClick={handleClick} />);

      const button = screen.getByRole('button');
      button.focus();
      await user.keyboard('{Enter}');

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    // BTN-16: Spaceキーでクリックできる
    it('Spaceキーでクリックできる', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();

      render(<Default onClick={handleClick} />);

      const button = screen.getByRole('button');
      button.focus();
      await user.keyboard(' ');

      expect(handleClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('ローディング状態', () => {
    // BTN-17: loading=trueでスピナーが表示される
    it('loading状態でスピナーが表示される', () => {
      render(<Default loading />);

      // スピナーはSpinnerコンポーネントとして描画される
      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
    });

    // BTN-18: loadingTextが指定されていればテキストが切り替わる
    it('loading状態でloadingTextが表示される', () => {
      render(<Default loading loadingText="読み込み中..." />);

      expect(screen.getByText('読み込み中...')).toBeInTheDocument();
    });

    // BTN-19: loadingTextが未指定なら元のchildrenが表示される
    it('loadingTextが未指定の場合は元のchildrenが表示される', () => {
      render(<Button loading>保存</Button>);

      expect(screen.getByText('保存')).toBeInTheDocument();
    });
  });

  describe('アクセシビリティ', () => {
    // BTN-20: role="button"が設定されている
    it('role="button"が設定されている', () => {
      render(<Default />);

      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    // BTN-21: disabled時にdisabled属性が設定される
    it.each([false, true])('disabledはloading=%sでも有効になる', (loading) => {
      render(<Default disabled loading={loading} />);

      expect(screen.getByRole('button')).toBeDisabled();
    });

    it('loadingに切り替えてもフォーカスが残りaria-disabledが付く', () => {
      const { rerender } = render(<Default />);
      const button = screen.getByRole('button');
      button.focus();

      rerender(<Default loading />);

      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toBeDisabled();
      expect(button).toHaveFocus();
    });

    // BTN-22: フォーカス可能
    it('フォーカス可能', () => {
      render(<Default />);

      const button = screen.getByRole('button');
      button.focus();
      expect(button).toHaveFocus();
    });
  });

  describe('エラーケース', () => {
    // BTN-23: childrenが空でもクラッシュしない
    it('childrenが空でもクラッシュしない', () => {
      render(<Default>{''}</Default>);

      expect(screen.getByRole('button')).toBeInTheDocument();
    });
  });
});
