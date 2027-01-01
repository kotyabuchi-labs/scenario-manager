import { isNil } from 'ramda';

import { token } from '@/styled-system/tokens';

import type { Box } from './captureRange';

/** 要素と、破線の白い縁の間 */
const GAP = 2;
/** 破線の太さに対する、白い縁までの太さ */
const HALO_RATIO = 2.2;
/** ダイアログで画像を見せる大きさ（px）。高さは FeedbackElement/styles.ts の elementPreview の maxH。ここまで縮めても破線が見える太さにする */
const SHOWN = { width: 470, height: 160 };
const SHOWN_LINE = 1.7;

/** 写した画像の上で、選んだ要素を破線で囲む。box は画像の左上からの位置。 */
export const drawOutline = (
  canvas: HTMLCanvasElement,
  box: Box,
  radius: number,
  scale: number,
) => {
  const context = canvas.getContext('2d');
  if (isNil(context)) return;
  const width = canvas.width / scale;
  const height = canvas.height / scale;
  const line =
    SHOWN_LINE * Math.max(1, width / SHOWN.width, height / SHOWN.height);
  const halo = line * HALO_RATIO;
  // 要素の中身に重ねない。画像の端では、切れないように内側へ寄せる
  const inset = halo / 2;
  const distance = GAP + inset;
  const left = Math.max(inset, box.x - distance);
  const top = Math.max(inset, box.y - distance);
  const right = Math.min(width - inset, box.x + box.width + distance);
  const bottom = Math.min(height - inset, box.y + box.height + distance);

  context.save();
  context.scale(scale, scale);
  context.beginPath();
  context.roundRect(
    left,
    top,
    right - left,
    bottom - top,
    Math.min(radius + distance, (right - left) / 2, (bottom - top) / 2),
  );
  // 濃い部品や写真の上でも見えるよう、白い縁を敷く
  context.strokeStyle = token('colors.white');
  context.lineWidth = halo;
  context.stroke();
  context.strokeStyle = token('colors.marker.500');
  context.lineWidth = line;
  context.setLineDash([line * 3, line * 2]);
  context.stroke();
  context.restore();
};
