import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createStyleContext } from './create-style-context';

import type { ComponentPropsWithoutRef } from 'react';

describe('createStyleContext', () => {
  it('レシピにはバリアントを渡し、DOM には要素の属性だけを渡す', () => {
    const recipe = Object.assign(
      vi.fn(() => ({ root: 'recipe-root', label: 'recipe-label' })),
      { variantKeys: ['size', 'focusStyle'] },
    );
    const { withProvider, withContext } = createStyleContext(recipe);
    type RootProps = ComponentPropsWithoutRef<'div'> & {
      size?: 'lg';
      focusStyle?: 'field';
    };
    const Root = withProvider<HTMLDivElement, RootProps>('div', 'root');
    const Label = withContext<
      HTMLSpanElement,
      ComponentPropsWithoutRef<'span'>
    >('span', 'label');

    render(
      <Root title="項目" className="custom-root" size="lg" focusStyle="field">
        <Label className="custom-label">ラベル</Label>
      </Root>,
    );

    expect(recipe).toHaveBeenCalledWith({ size: 'lg', focusStyle: 'field' });
    const root = screen.getByTitle('項目');
    expect(root).toHaveClass('recipe-root', 'custom-root');
    expect(root).not.toHaveAttribute('size');
    expect(root).not.toHaveAttribute('focusStyle');
    expect(screen.getByText('ラベル')).toHaveClass(
      'recipe-label',
      'custom-label',
    );
  });
});
