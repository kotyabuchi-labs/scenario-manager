import { describe, expect, it } from 'vitest';

import { scenarioFixture } from '../_components/ScenarioDetailPanel/fixtures';
import { getScenarioDetailSections } from '../sections';

describe('getScenarioDetailSections', () => {
  it('表示される本文のアンカーとラベルを順番どおりに返す', () => {
    expect(getScenarioDetailSections(scenarioFixture)).toEqual([
      { id: 'overview', label: '概要' },
      { id: 'info', label: '基本情報' },
      { id: 'tags', label: 'タグ' },
      { id: 'reviews', label: 'レビュー' },
      { id: 'sessions', label: '関連セッション' },
      { id: 'videos', label: 'プレイ動画' },
    ]);
  });

  it.each([
    null,
    '',
    '  ',
  ])('説明文がない場合は概要を目次に出さない (%j)', (description) => {
    const sections = getScenarioDetailSections({
      ...scenarioFixture,
      description,
    });
    expect(sections.map(({ id }) => id)).toEqual([
      'info',
      'tags',
      'reviews',
      'sessions',
      'videos',
    ]);
  });

  it('タグがない場合はタグを目次に出さない', () => {
    const sections = getScenarioDetailSections({
      ...scenarioFixture,
      tags: [],
    });
    expect(sections.map(({ id }) => id)).toEqual([
      'overview',
      'info',
      'reviews',
      'sessions',
      'videos',
    ]);
  });
});
