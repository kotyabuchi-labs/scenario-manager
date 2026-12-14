// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionCardSkeleton } from './SessionCardSkeleton';

describe('SessionCardSkeleton', () => {
  it('カードの形を読み上げの対象から外す', () => {
    const { unmount } = render(<SessionCardSkeleton hasAction />);

    expect(screen.getByRole('article', { hidden: true })).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    unmount();
  });
});
