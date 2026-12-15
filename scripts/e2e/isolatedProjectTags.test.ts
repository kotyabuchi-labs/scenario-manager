import { describe, expect, it } from 'vitest';

import { DESKTOP_ONLY_TAG, MOBILE_ONLY_TAG } from '../../e2e/projectTags';
import config from '../../playwright.isolated.config';

const grepInvertOf = (name: string) => {
  const project = config.projects?.find((item) => item.name === name);
  if (project === undefined) throw new Error(`${name} がありません`);
  const patterns = [project.grepInvert ?? []].flat();
  return (title: string) => patterns.some((pattern) => pattern.test(title));
};

describe('isolated の構成ごとの登録', () => {
  it('PC だけのテストはスマホの構成（mobile-chrome）に登録しない', () => {
    expect(grepInvertOf('mobile-chrome')(`ベル ${DESKTOP_ONLY_TAG}`)).toBe(
      true,
    );
    expect(grepInvertOf('chromium')(`ベル ${DESKTOP_ONLY_TAG}`)).toBe(false);
  });

  it('スマホだけのテストは PC の構成（chromium）に登録しない', () => {
    expect(grepInvertOf('chromium')(`ナビ ${MOBILE_ONLY_TAG}`)).toBe(true);
    expect(grepInvertOf('mobile-chrome')(`ナビ ${MOBILE_ONLY_TAG}`)).toBe(
      false,
    );
  });

  it('どちらの印も無いテストは両方の構成に登録する', () => {
    expect(grepInvertOf('chromium')('通知 @case:a')).toBe(false);
    expect(grepInvertOf('mobile-chrome')('通知 @case:a')).toBe(false);
  });
});
