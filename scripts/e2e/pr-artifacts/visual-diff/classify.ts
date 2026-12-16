import { isNil } from 'ramda';

import { compareScreenshots } from './compare';
import { DEFAULT_VIEWPORT } from './resolveViewport';

import type { StoryEntry } from './affectedStories';
import type { CaptureResult } from './capture';
import type { ReportItem } from './report';

const toDataUri = (jpeg: Buffer) =>
  `data:image/jpeg;base64,${jpeg.toString('base64')}`;

/** PNG の IHDR から幅と高さを読む（全体を展開しない）。 */
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const pngSize = (png: Buffer) => ({
  width: png.readUInt32BE(PNG_WIDTH_OFFSET),
  height: png.readUInt32BE(PNG_HEIGHT_OFFSET),
});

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
          ...pngSize(headShot.png),
          headImage: toDataUri(headShot.jpeg),
        };
  if (isNil(headShot))
    return {
      story,
      viewport: baseShot.viewport,
      status: 'removed',
      ...pngSize(baseShot.png),
      baseImage: toDataUri(baseShot.jpeg),
    };
  const comparison = compareScreenshots(baseShot.png, headShot.png);
  if (comparison.status === 'unchanged') return null;
  return {
    story,
    viewport: headShot.viewport,
    status: 'changed',
    diffRatio: comparison.diffRatio,
    width: comparison.width,
    height: comparison.height,
    regions: comparison.regions,
    baseImage: toDataUri(baseShot.jpeg),
    headImage: toDataUri(headShot.jpeg),
  };
};
