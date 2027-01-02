import { describe, expect, it } from 'vitest';

import { truncate } from '../format';

describe('truncate', () => {
  it('絵文字の途中で切れるときは、半分だけを残さない', () => {
    expect(truncate('ab🎲cd', 4)).toBe('ab…');
    expect(truncate('ab🎲cd', 5)).toBe('ab🎲…');
  });
});
