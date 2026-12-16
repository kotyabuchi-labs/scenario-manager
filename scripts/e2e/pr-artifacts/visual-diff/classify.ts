import { isNil } from 'ramda';

import { compareScreenshots } from './compare';
import { DEFAULT_VIEWPORT } from './resolveViewport';

import type { StoryEntry } from './affectedStories';
import type { CaptureResult } from './capture';
import type { ReportItem } from './report';

const toDataUri = (jpeg: Buffer) =>
  `data:image/jpeg;base64,${jpeg.toString('base64')}`;

/**
 * 比較元と head の撮影結果から、報告に載せる項目を作る。差なしは null（件数だけ数える）。
 * Story が片方にしか無いときは null を渡す。
 */
export const classifyCaptures = (
  story: StoryEntry,
  base: CaptureResult | null,
  head: CaptureResult | null,
): ReportItem | null => {
  const sides = [
    ['比較元', base],
    ['head', head],
  ] as const;
  for (const [side, result] of sides)
    if (result?.status === 'failed')
      return {
        story,
        viewport:
          result.viewport ??
          (base?.status === 'captured' ? base.shot.viewport : null) ??
          (head?.status === 'captured' ? head.shot.viewport : null) ??
          DEFAULT_VIEWPORT,
        status: 'failed',
        reason: `${side}: ${result.reason}`,
      };
  const baseShot = base?.status === 'captured' ? base.shot : null;
  const headShot = head?.status === 'captured' ? head.shot : null;
  if (isNil(baseShot))
    return isNil(headShot)
      ? null
      : {
          story,
          viewport: headShot.viewport,
          status: 'added',
          headImage: toDataUri(headShot.jpeg),
        };
  if (isNil(headShot))
    return {
      story,
      viewport: baseShot.viewport,
      status: 'removed',
      baseImage: toDataUri(baseShot.jpeg),
    };
  const comparison = compareScreenshots(baseShot.png, headShot.png);
  if (comparison.status === 'unchanged') return null;
  return {
    story,
    viewport: headShot.viewport,
    status: 'changed',
    diffRatio: comparison.diffRatio,
    baseImage: toDataUri(baseShot.jpeg),
    headImage: toDataUri(headShot.jpeg),
  };
};
