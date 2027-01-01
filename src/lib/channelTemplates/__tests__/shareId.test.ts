import { describe, expect, it } from 'vitest';

import { formatShareId, parseShareId } from '../shareId';

const ID = 'K7M2QX9R4TBN';

describe('parseShareId', () => {
  it(
    '大文字と小文字・「-」の有無・前後の空白が違っても、同じ ID として読む',
    {
      meta: {
        criteria: ['profile.channel-templates-share.import.id-format'],
      },
    },
    () => {
      for (const input of [
        'K7M2-QX9R-4TBN',
        'K7M2QX9R4TBN',
        'k7m2-qx9r-4tbn',
        '  K7m2qx9r-4TBN\n',
      ]) {
        expect(parseShareId(input), input).toBe(ID);
      }
    },
  );

  it('共有リンクから ID を読む', () => {
    for (const link of [
      'https://example.com/settings/channel-templates?share=K7M2-QX9R-4TBN',
      ' http://localhost:3000/settings/channel-templates?share=k7m2qx9r4tbn#top ',
    ]) {
      expect(parseShareId(link), link).toBe(ID);
    }
  });

  it('ID の形でない文字は読まない', () => {
    for (const input of [
      '',
      'K7M2-QX9R-4TB',
      'K7M2-QX9R-4TBNN',
      // 使わない文字
      'K7M2-QX9R-4TBI',
      'K7M2-QX9R-4TBL',
      'K7M2-QX9R-4TBO',
      'K7M2-QX9R-4TBU',
      'https://example.com/settings/channel-templates',
      'https://example.com/K7M2-QX9R-4TBN',
      'いつもの卓',
    ]) {
      expect(parseShareId(input), input).toBeNull();
    }
  });
});

describe('formatShareId', () => {
  it('4文字ごとに区切る', () => {
    expect(formatShareId(ID)).toBe('K7M2-QX9R-4TBN');
  });
});
