import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

import { findRegions } from './regions';

import type { Region } from './regions';

type Comparison = {
  status: 'changed' | 'unchanged';
  /** 変わった画素の割合（0〜1）。大きさが違うときは、大きい方の面積に対する割合 */
  diffRatio: number;
  /** 比べた大きさ（両方を左上でそろえ、大きい方に広げた大きさ） */
  width: number;
  height: number;
  /** 変わった箇所（ピンを打つ矩形） */
  regions: Region[];
};

/** 1画素ごとの色の差の許容（pixelmatch の既定）。アンチエイリアスは差として数えない。 */
const PIXEL_THRESHOLD = 0.005;
/**
 * これ未満の画素数の差は、描画の揺れとして「差なし」にする。割合で決めると、縦に長いページでは
 * 小さなアイコンやバッジの変化（数百画素）を見落とすため、画素数で決める。
 */
const CHANGED_PIXELS = 20;

/** 広げた部分の色。どちらの画像にも現れにくい不透明のマゼンタにして、必ず差として数えさせる。 */
const PADDING_RGBA = [255, 0, 255, 255] as const;

/** 左上をそろえて大きい方の大きさに広げる。 */
const padTo = (image: PNG, width: number, height: number) => {
  if (image.width === width && image.height === height) return image.data;
  const padded = new PNG({ width, height });
  for (let offset = 0; offset < padded.data.length; offset += 4)
    padded.data.set(PADDING_RGBA, offset);
  PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
  return padded.data;
};

/** 比較元と head のスクリーンショット（PNG）を比べる。 */
export const compareScreenshots = (base: Buffer, head: Buffer): Comparison => {
  const baseImage = PNG.sync.read(base);
  const headImage = PNG.sync.read(head);
  const width = Math.max(baseImage.width, headImage.width);
  const height = Math.max(baseImage.height, headImage.height);
  const mask = new Uint8Array(width * height * 4);
  const mismatched = pixelmatch(
    padTo(baseImage, width, height),
    padTo(headImage, width, height),
    mask,
    width,
    height,
    { threshold: PIXEL_THRESHOLD, diffMask: true },
  );
  const sameSize =
    baseImage.width === headImage.width &&
    baseImage.height === headImage.height;
  const status =
    sameSize && mismatched < CHANGED_PIXELS ? 'unchanged' : 'changed';
  return {
    status,
    diffRatio: mismatched / (width * height),
    width,
    height,
    regions: status === 'changed' ? findRegions(mask, width, height) : [],
  };
};

export type { Comparison };
