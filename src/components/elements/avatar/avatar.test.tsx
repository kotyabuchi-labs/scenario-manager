import { composeStories } from '@storybook/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Avatar } from './avatar';
import * as stories from './avatar.stories';
import { avatar } from './styles';

// StorybookのStoryからテスト用コンポーネントを生成
const {
  Default,
  WithImage,
  WithFallback,
  SizeXs,
  SizeSm,
  SizeMd,
  SizeLg,
  SizeXl,
} = composeStories(stories);

describe('Avatar', () => {
  it('画像が無いときも alt を名前として持つ', () => {
    render(<Avatar alt="山田" initial="山" />);

    expect(screen.getByRole('img', { name: '山田' })).toBeInTheDocument();
  });

  it('aria-hidden のときは名前を付けない', () => {
    render(<Avatar alt="山田" initial="山" aria-hidden />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  describe('画像表示', () => {
    // AVT-01: 画像が正しく表示される
    it('srcが指定されている場合、画像が表示される', async () => {
      render(<WithImage />);

      // 画像のロード完了を待つ
      await waitFor(() => {
        const img = screen.getByRole('img');
        expect(img).toBeInTheDocument();
      });
    });

    // AVT-02: alt属性が設定される
    it('alt属性が正しく設定される', async () => {
      render(<WithImage />);

      await waitFor(() => {
        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('alt');
      });
    });
  });

  describe('フォールバック', () => {
    // AVT-03: 画像なしでフォールバックが表示される
    it('srcがない場合、フォールバックアイコンが表示される', () => {
      render(<WithFallback />);

      // Userアイコン（SVG）が表示される
      const fallback = screen.getByTestId('avatar-fallback');
      expect(fallback).toBeInTheDocument();
    });

    // AVT-04: カスタムフォールバックが表示される
    it('カスタムフォールバックが渡された場合、それが表示される', () => {
      render(
        <Default fallback={<span data-testid="custom-fallback">AB</span>} />,
      );

      expect(screen.getByTestId('custom-fallback')).toBeInTheDocument();
      expect(screen.getByText('AB')).toBeInTheDocument();
    });

    it('画像がない場合はイニシャルをカスタムフォールバックより優先する', () => {
      render(<Default initial="山" fallback={<span>AB</span>} />);

      expect(screen.getByText('山')).toBeInTheDocument();
      expect(screen.queryByText('AB')).not.toBeInTheDocument();
    });

    it('画像がある場合はイニシャルを表示しない', () => {
      render(<WithImage initial="山" />);

      expect(screen.getByRole('img')).toBeInTheDocument();
      expect(screen.queryByText('山')).not.toBeInTheDocument();
    });
  });

  describe('画像の読み込みの失敗', () => {
    const src = '/storybook/avatar-haruka.jpg';

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('画像の代わりにイニシャルを表示し、alt の名前を保つ', () => {
      render(
        <Avatar src={src} alt="山田" initial="山" fallback={<span>AB</span>} />,
      );

      fireEvent.error(screen.getByAltText('山田'));

      expect(screen.getByText('山')).toBeInTheDocument();
      expect(screen.queryByText('AB')).not.toBeInTheDocument();
      expect(screen.queryByAltText('山田')).not.toBeInTheDocument();
      expect(screen.getByRole('img', { name: '山田' })).toBeInTheDocument();
    });

    it('イニシャルが無ければ、渡された代わりの要素を表示する', () => {
      render(<Avatar src={src} alt="山田" fallback={<span>AB</span>} />);

      fireEvent.error(screen.getByAltText('山田'));

      expect(screen.getByText('AB')).toBeInTheDocument();
    });

    it('イニシャルも代わりの要素も無ければ、人型のアイコンを表示する', () => {
      render(<Avatar src={src} alt="山田" />);

      fireEvent.error(screen.getByAltText('山田'));

      expect(
        screen.getByTestId('avatar-fallback').querySelector('svg'),
      ).toBeInTheDocument();
    });

    it('aria-hidden のときは、代わりの表示にも名前を付けない', () => {
      render(<Avatar src={src} alt="山田" initial="山" aria-hidden />);

      fireEvent.error(screen.getByAltText('山田'));

      expect(screen.getByText('山')).toBeInTheDocument();
      expect(
        screen.queryByRole('img', { hidden: true }),
      ).not.toBeInTheDocument();
    });

    it('ハイドレーションより前に失敗していた画像も、代わりの表示にする', () => {
      // 読み込みを終えたのに幅が 0 = 壊れた画像（error イベントは既に過ぎている）
      vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
        true,
      );
      vi.spyOn(
        HTMLImageElement.prototype,
        'naturalWidth',
        'get',
      ).mockReturnValue(0);

      render(<Avatar src={src} alt="山田" initial="山" />);

      expect(screen.getByText('山')).toBeInTheDocument();
    });

    it('読み込み済みで幅のある画像は、そのまま表示する', () => {
      vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
        true,
      );
      vi.spyOn(
        HTMLImageElement.prototype,
        'naturalWidth',
        'get',
      ).mockReturnValue(64);

      render(<Avatar src={src} alt="山田" initial="山" />);

      expect(screen.getByAltText('山田')).toBeInTheDocument();
      expect(screen.queryByText('山')).not.toBeInTheDocument();
    });

    it('src が変わったら、新しい画像を表示する', () => {
      const { rerender } = render(<Avatar src={src} alt="山田" initial="山" />);
      fireEvent.error(screen.getByAltText('山田'));
      expect(screen.getByText('山')).toBeInTheDocument();

      rerender(
        <Avatar src="/storybook/scenario-umibe.jpg" alt="山田" initial="山" />,
      );

      expect(screen.getByAltText('山田')).toBeInTheDocument();
      expect(screen.queryByText('山')).not.toBeInTheDocument();
    });
  });

  describe('サイズバリエーション', () => {
    it.each([
      ['xs', '6', 'labelSmall'],
      ['sm', '7', 'xs'],
      ['md', '9', 'sm'],
      ['md-plus', '10', 'md'],
      ['lg', '11', 'md'],
      ['xl', '16', '2xl'],
    ] as const)('size="%s" の寸法と文字サイズを定義する', (size, dimension, fontSize) => {
      expect(avatar.raw({ size })).toMatchObject({
        width: dimension,
        height: dimension,
        fontSize,
      });
    });

    // AVT-05: xsサイズが正しく表示される
    it('size="xs"でdata-size属性がxsになる', () => {
      render(<SizeXs />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'xs');
    });

    // AVT-06: smサイズが正しく表示される
    it('size="sm"でdata-size属性がsmになる', () => {
      render(<SizeSm />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'sm');
    });

    // AVT-07: mdサイズ（デフォルト）が正しく表示される
    it('size="md"でdata-size属性がmdになる', () => {
      render(<SizeMd />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'md');
    });

    // AVT-08: lgサイズが正しく表示される
    it('size="lg"でdata-size属性がlgになる', () => {
      render(<SizeLg />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'lg');
    });

    // AVT-09: xlサイズが正しく表示される
    it('size="xl"でdata-size属性がxlになる', () => {
      render(<SizeXl />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'xl');
    });
  });

  describe('デフォルト値', () => {
    // AVT-10: sizeのデフォルト値がmdである
    it('sizeを指定しない場合、mdがデフォルト', () => {
      render(<Default />);

      const avatar = screen.getByTestId('avatar');
      expect(avatar).toHaveAttribute('data-size', 'md');
    });
  });

  describe('アクセシビリティ', () => {
    // AVT-11: 画像にalt属性が必須
    it('画像にはalt属性が設定されている', async () => {
      render(<WithImage />);

      await waitFor(() => {
        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('alt');
        expect(img.getAttribute('alt')).not.toBe('');
      });
    });
  });

  describe('形のバリエーション', () => {
    it('shapeを指定しない場合はcircleで表示する', () => {
      render(<Default />);

      expect(screen.getByTestId('avatar')).toHaveAttribute(
        'data-shape',
        'circle',
      );
      expect(avatar.raw()).toMatchObject({ borderRadius: 'full' });
    });

    it('shape="square"で角丸の四角を適用する', () => {
      render(<Default shape="square" />);

      const element = screen.getByTestId('avatar');
      expect(element).toHaveAttribute('data-shape', 'square');
      expect(element).toHaveClass(avatar({ shape: 'square' }));
    });

    it.each([
      ['xs', 'lg'],
      ['sm', 'lg-plus'],
      ['md', 'xl'],
      ['md-plus', 'xl'],
      ['lg', 'xl-plus'],
      ['xl', '3xl-minus'],
    ] as const)('size="%s" の角丸の四角を定義する', (size, borderRadius) => {
      expect(avatar.raw({ size, shape: 'square' })).toMatchObject({
        borderRadius,
      });
    });
  });
});
