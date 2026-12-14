import { describe, expect, it } from 'vitest';

import { urlInputSchema } from '../_components/schema';

describe('urlInputSchema', () => {
  it.each([
    ['', 'URLを入力してください'],
    ['シナリオのURL', '有効なURLを入力してください'],
    [
      'https://example.com/scenario',
      'BOOTH か TALTO のページの URL を入力してください',
    ],
  ])('「%s」をエラーにする', (url, message) => {
    const result = urlInputSchema.safeParse({ url });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it.each([
    'https://example.booth.pm/items/12345',
    'https://talto.cc/projects/example',
  ])('「%s」を受け付ける', (url) => {
    expect(urlInputSchema.safeParse({ url })).toMatchObject({
      success: true,
      data: { url },
    });
  });
});
