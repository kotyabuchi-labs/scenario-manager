import { describe, expect, it } from 'vitest';

import robots from '../robots';

import type { MetadataRoute } from 'next';

type RobotsRule = Exclude<MetadataRoute.Robots['rules'], unknown[]>;

const toRuleList = (rules: MetadataRoute.Robots['rules']): RobotsRule[] =>
  Array.isArray(rules) ? rules : [rules];

const findRuleFor = (userAgent: string) =>
  toRuleList(robots().rules).find((rule) =>
    [rule.userAgent].flat().includes(userAgent),
  );

describe('robots', () => {
  it('すべてのクローラーに API とログイン後の画面を巡回させない', () => {
    const rule = findRuleFor('*');

    expect(rule?.allow).toBe('/');
    expect(rule?.disallow).toEqual(
      expect.arrayContaining([
        '/api/',
        '/home',
        '/notifications',
        '/profile',
        '/settings',
      ]),
    );
  });

  it('AI の学習用クローラーにはサイト全体を巡回させない', () => {
    for (const crawler of ['GPTBot', 'ClaudeBot', 'CCBot', 'Bytespider']) {
      expect(findRuleFor(crawler)?.disallow).toBe('/');
    }
  });
});
