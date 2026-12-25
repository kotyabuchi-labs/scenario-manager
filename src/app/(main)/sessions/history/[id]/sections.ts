import type { TocSection } from '@/components/blocks/SectionToc';

export const ENDED_SESSION_SECTION_IDS = {
  companions: 'session-companions',
  review: 'session-review',
} as const;

export const ENDED_SESSION_SECTIONS: TocSection[] = [
  { id: ENDED_SESSION_SECTION_IDS.companions, label: 'いっしょに遊んだ人' },
  { id: ENDED_SESSION_SECTION_IDS.review, label: 'シナリオのレビュー' },
];
