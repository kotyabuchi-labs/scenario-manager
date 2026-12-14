import type { ParsedScenario } from '@/lib/scenario-fetcher/types';

export const emptyParsed: ParsedScenario = {
  title: null,
  author: null,
  minPlayer: null,
  maxPlayer: null,
  minPlaytime: null,
  maxPlaytime: null,
  sourceType: 'booth',
  sourceUrl: 'https://booth.pm/ja/items/123456',
};

export const boothParsed: ParsedScenario = {
  ...emptyParsed,
  title: { value: '霧の向こうの灯台', confidence: 'high' },
  author: { value: '灯台文庫', confidence: 'high' },
  minPlayer: { value: 2, confidence: 'high' },
  maxPlayer: { value: 4, confidence: 'high' },
  minPlaytime: { value: 5400, confidence: 'high' },
  maxPlaytime: { value: 12600, confidence: 'high' },
};

export const taltoParsed: ParsedScenario = {
  ...emptyParsed,
  maxPlayer: { value: 3, confidence: 'low' },
  sourceType: 'talto',
  sourceUrl: 'https://talto.cc/projects/sample',
};
