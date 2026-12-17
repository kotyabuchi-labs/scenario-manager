import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { InteractionModalityTracker } from './InteractionModalityTracker';

describe('InteractionModalityTracker', () => {
  afterEach(() => {
    delete document.documentElement.dataset.modality;
  });

  it('マウス・タップで操作すると html に pointer を記録する', () => {
    render(<InteractionModalityTracker />);

    fireEvent.pointerDown(document.body);

    expect(document.documentElement.dataset.modality).toBe('pointer');
  });

  it('キーボードで操作すると html に keyboard を記録する', () => {
    render(<InteractionModalityTracker />);

    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'Tab' });

    expect(document.documentElement.dataset.modality).toBe('keyboard');
  });

  it('修飾キーだけを押したときは記録を変えない', () => {
    render(<InteractionModalityTracker />);

    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'Shift' });

    expect(document.documentElement.dataset.modality).toBe('pointer');
  });

  it('外したときは記録を消す', () => {
    const { unmount } = render(<InteractionModalityTracker />);
    fireEvent.pointerDown(document.body);

    unmount();

    expect(document.documentElement.dataset.modality).toBeUndefined();
  });
});
