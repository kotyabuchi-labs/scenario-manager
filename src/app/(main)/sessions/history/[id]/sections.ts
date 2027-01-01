import type { TocSection } from '@/components/blocks/SectionToc';

export const ENDED_SESSION_SECTION_IDS = {
  recap: 'session-recap',
  companions: 'session-companions',
  review: 'session-review',
} as const;

/** 目次に並べる、表示している節。「いっしょに遊んだ人」しか無ければ、目次を出さないので空にする。 */
export const getEndedSessionSections = ({
  hasRecap,
  hasReview,
}: {
  hasRecap: boolean;
  hasReview: boolean;
}): TocSection[] => {
  if (!hasRecap && !hasReview) return [];
  return [
    ...(hasRecap
      ? [{ id: ENDED_SESSION_SECTION_IDS.recap, label: '振り返り' }]
      : []),
    { id: ENDED_SESSION_SECTION_IDS.companions, label: 'いっしょに遊んだ人' },
    ...(hasReview
      ? [{ id: ENDED_SESSION_SECTION_IDS.review, label: 'シナリオのレビュー' }]
      : []),
  ];
};
