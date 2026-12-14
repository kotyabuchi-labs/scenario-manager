import { composeStories } from '@storybook/react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import * as stories from './DistributionSection.stories';

const { Empty, WithErrors } = composeStories(stories);

it.each([
  'https://example.booth.pm/items/123?ref=share',
  'https://talto.cc/projects/123',
])('対応URL %s の案内を300ms後に表示し、入力値をリンクに渡す', (url) => {
  vi.useFakeTimers();
  try {
    render(<Empty />);
    const input = screen.getByRole('textbox', { name: '配布URL' });
    const liveRegion = screen
      .getByRole('region', { name: '配布' })
      .querySelector('[aria-live="polite"]');
    expect(liveRegion).toBeEmptyDOMElement();

    fireEvent.change(input, { target: { value: url } });
    act(() => vi.advanceTimersByTime(299));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1));
    const note = screen.getByRole('note');
    expect(note.parentElement).toBe(liveRegion);
    expect(
      within(note).getByRole('link', { name: 'URLから読み込む' }),
    ).toHaveAttribute(
      'href',
      `/scenarios/import?url=${encodeURIComponent(url)}`,
    );

    fireEvent.change(input, { target: { value: 'https://example.com/' } });
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toBeEmptyDOMElement();
  } finally {
    vi.useRealTimers();
  }
});

it('配布URLのエラーを入力欄の説明として関連付ける', () => {
  render(<WithErrors />);

  expect(
    screen.getByRole('textbox', { name: '配布URL' }),
  ).toHaveAccessibleDescription('配布URLは有効なURL形式で入力してください');
});
