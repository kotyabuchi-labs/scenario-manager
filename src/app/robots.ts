import type { MetadataRoute } from 'next';

/** 検索に載せる意味がなく、巡回されると Worker の負荷になるだけのパス */
const PRIVATE_PATHS = [
  '/api/',
  '/auth/',
  '/logout',
  '/home',
  '/notifications',
  '/profile',
  '/settings',
];

/**
 * AI の学習用に大量に巡回するクローラー。
 * robots.txt に従うものだけに効く（従わないものは Cloudflare の側で止める）。
 */
const AI_TRAINING_CRAWLERS = [
  'GPTBot',
  'ClaudeBot',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'Bytespider',
  'Meta-ExternalAgent',
  'Amazonbot',
  'PerplexityBot',
];

/** /robots.txt として配信する巡回のルール */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
      { userAgent: AI_TRAINING_CRAWLERS, disallow: '/' },
    ],
  };
}
