import type { TocSection } from '@/components/blocks/SectionToc';
import type { ScenarioDetail } from './interface';

export const SCENARIO_DETAIL_SECTION_IDS = {
  overview: 'overview',
  info: 'info',
  tags: 'tags',
  reviews: 'reviews',
  sessions: 'sessions',
  videos: 'videos',
} as const;

/** 本文に存在するセクションだけを目次に出す。 */
export const getScenarioDetailSections = (
  scenario: Pick<ScenarioDetail, 'description' | 'tags'>,
): TocSection[] => [
  ...(scenario.description?.trim()
    ? [{ id: SCENARIO_DETAIL_SECTION_IDS.overview, label: '概要' }]
    : []),
  { id: SCENARIO_DETAIL_SECTION_IDS.info, label: '基本情報' },
  ...(scenario.tags.length > 0
    ? [{ id: SCENARIO_DETAIL_SECTION_IDS.tags, label: 'タグ' }]
    : []),
  { id: SCENARIO_DETAIL_SECTION_IDS.reviews, label: 'レビュー' },
  { id: SCENARIO_DETAIL_SECTION_IDS.sessions, label: '関連セッション' },
  { id: SCENARIO_DETAIL_SECTION_IDS.videos, label: 'プレイ動画' },
];
