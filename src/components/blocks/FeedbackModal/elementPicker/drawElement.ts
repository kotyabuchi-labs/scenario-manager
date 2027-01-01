import { isNil } from 'ramda';

import { findCaptureRange, measureVisibleBox } from './captureRange';
import { drawOutline } from './drawOutline';
import { drawScreen } from './drawScreen';
import { waitForSettledStyle } from './waitForSettledStyle';

import type { Box } from './captureRange';

/** 画像の長辺の上限（px） */
const MAX_SIDE = 2000;
/** 切り出す前の画面全体の画素数の上限。スマホのブラウザーが扱える大きさに収める */
const MAX_SCREEN_PIXELS = 16_000_000;

/** 時間切れなどで何も描けなくても、ライブラリは成功として空の画像を返す */
const isBlank = ({ data }: ImageData) =>
  !data.some((value, index) => index % 4 === 3 && value > 0);

/** 描いた画面から範囲を切り出す。透けている所は、画面の地の色になる */
const cropCanvas = (source: HTMLCanvasElement, range: Box, scale: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(range.width * scale);
  canvas.height = Math.round(range.height * scale);
  const context = canvas.getContext('2d');
  if (isNil(context)) throw new Error('画像を切り出せませんでした');
  context.drawImage(source, -range.x * scale, -range.y * scale);
  if (isBlank(context.getImageData(0, 0, canvas.width, canvas.height)))
    throw new Error('何も描けませんでした');
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = getComputedStyle(document.body).backgroundColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'source-over';
  return canvas;
};

const isHidden = ({ width, height }: Box) => width === 0 || height === 0;

/** 要素の見えている部分。枠を付けたあとにスクロールして隠れていたら、見える所まで戻す */
const showElement = (
  element: Element,
  screen: Pick<Box, 'width' | 'height'>,
) => {
  const visible = measureVisibleBox(element, screen);
  if (!isHidden(visible)) return visible;
  element.scrollIntoView({
    block: 'center',
    inline: 'nearest',
    behavior: 'instant',
  });
  const shown = measureVisibleBox(element, screen);
  if (isHidden(shown)) throw new Error('要素が画面に見えていません');
  return shown;
};

/**
 * 要素とその周りの、いまの見た目を描き、要素を破線で囲む。
 * 利用者が書いた文字と選んだ値は写さない。
 */
export const drawElement = async (
  element: Element,
): Promise<HTMLCanvasElement> => {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  showElement(element, { width, height });
  await waitForSettledStyle(document.body);
  const target = showElement(element, { width, height });
  const range = findCaptureRange(target, { width, height });
  const scale = Math.min(
    window.devicePixelRatio,
    MAX_SIDE / Math.max(range.width, range.height),
    Math.sqrt(MAX_SCREEN_PIXELS / (width * height)),
  );
  const canvas = cropCanvas(
    await drawScreen({ width, height }, range, scale),
    range,
    scale,
  );
  drawOutline(
    canvas,
    { ...target, x: target.x - range.x, y: target.y - range.y },
    Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0,
    scale,
  );
  return canvas;
};
