import type { ReviewCardProps } from './ReviewCard';

export const reviewByAuthor = {
  header: {
    kind: 'author',
    user: { userName: 'shiori_gm', nickname: 'しおり', image: null },
    role: 'PL',
  },
  review: {
    createdAt: '2026-11-05T12:00:00Z',
    rating: 5,
    openComment: '静かな雰囲気の中で少しずつ真相に近づく体験が良かったです。',
    spoilerComment: '手紙を読み返してから、最後の選択が変わりました。',
  },
} satisfies ReviewCardProps;

export const reviewForScenario = {
  header: {
    kind: 'scenario',
    scenario: { scenarioId: 'library', name: '雨音の図書館' },
    role: 'PL',
  },
  review: {
    createdAt: '2026-11-08T15:00:00Z',
    rating: 5,
    openComment: reviewByAuthor.review.openComment,
    spoilerComment: null,
  },
} satisfies ReviewCardProps;

export const spoilerReviewForScenario = {
  header: {
    kind: 'scenario',
    scenario: { scenarioId: 'deep-sea', name: '深海より還る声' },
    role: 'GM',
  },
  review: {
    createdAt: '2026-09-28T10:00:00Z',
    rating: 4,
    openComment: null,
    spoilerComment:
      '終盤のラジオの演出は、事前に音声を用意すると盛り上がります。',
  },
} satisfies ReviewCardProps;
