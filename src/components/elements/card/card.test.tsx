import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Card } from './card';
import * as stories from './card.stories';

import { card } from '@/styles/recipes/card';

const { Default } = composeStories(stories);

describe('Card', () => {
  it('見出しと本文を表示する', () => {
    render(<Default />);

    expect(
      screen.getByRole('heading', { name: 'Card Title', level: 3 }),
    ).toBeInTheDocument();
    expect(screen.getByText('This is a default card.')).toBeInTheDocument();
  });

  it('既定の角丸とオーバーフローのクラスを付ける', () => {
    render(
      <Card asChild>
        <article>Card</article>
      </Card>,
    );

    expect(screen.getByRole('article')).toHaveClass(
      'card--radius_lg',
      'card--overflow_hidden',
    );
  });

  it('指定した角丸、オーバーフロー、インタラクションのクラスを付ける', () => {
    render(
      <Card asChild interactive overflow="visible" radius="md">
        <a href="#details">詳細</a>
      </Card>,
    );

    expect(screen.getByRole('link', { name: '詳細' })).toHaveClass(
      'card--radius_md',
      'card--overflow_visible',
      'card--interactive_true',
    );
  });

  it('asChild のボタンをキーボードで操作できる', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Card asChild interactive>
        <button type="button" onClick={handleClick}>
          Open
        </button>
      </Card>,
    );

    await user.tab();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('通常時は枠を持たず、ホバーでは面の色だけを変える', () => {
    expect(card).toMatchObject({
      base: {
        bg: 'bg.card',
        boxShadow: 'none',
      },
      variants: {
        radius: {
          md: { borderRadius: '3xl-minus' },
          lg: { borderRadius: '3xl' },
        },
        overflow: {
          hidden: { overflow: 'hidden' },
          visible: { overflow: 'visible' },
        },
        interactive: {
          true: {
            transitionProperty: 'background-color',
            transitionDuration: 'fast',
          },
        },
      },
    });

    expect(card.base).not.toHaveProperty('border');
    expect(card.base).not.toHaveProperty('borderWidth');
    expect(card.base).not.toHaveProperty('borderStyle');
    expect(card.base).not.toHaveProperty('borderColor');
    expect(card).toHaveProperty('variants.interactive.true._hover', {
      bg: 'bg.cardHover',
    });
  });

  it('選択中は寸法を変えず、ホバーしても背景色と内側の線を維持する', () => {
    const selectedSurface = {
      bg: 'primary.subtleHover',
      boxShadow: 'inset 0 0 0 {borderWidths.hairline} {colors.border.focus}',
    };

    const currentPage = { ...selectedSurface, _hover: selectedSurface };
    expect(card).toMatchObject({
      variants: {
        interactive: {
          true: {
            _currentPage: currentPage,
            '&:has(a[aria-current="page"])': currentPage,
          },
        },
      },
    });
  });
});
