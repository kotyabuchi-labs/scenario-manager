import { describe, expect, it } from 'vitest';

import { createScenarioDraft, toFormInput } from './scenarioDraft';
import { scenarioFormSchema } from './schema';

const CURRENT_IMAGE_URL = 'https://example.com/cover.png';
const VALUES = scenarioFormSchema.parse({
  name: '海辺の町の怪奇譚',
  scenarioSystemId: 'coc7',
  handoutType: 'NONE',
  scenarioImageUrl: '',
  tagIds: [],
});

const restoreImageUrl = (scenarioImage: File | null) =>
  toFormInput(
    createScenarioDraft({ ...VALUES, scenarioImage }),
    CURRENT_IMAGE_URL,
  ).scenarioImageUrl;

describe('ログインし直したあとの画像の欄', () => {
  it('新しい画像を選んでいたら、選び直すまで今の画像を出す', () => {
    const selected = new File(['png'], 'new.png', { type: 'image/png' });
    expect(restoreImageUrl(selected)).toBe(CURRENT_IMAGE_URL);
  });

  it('画像を外していたら、外したままにする', () => {
    expect(restoreImageUrl(null)).toBe('');
  });
});
