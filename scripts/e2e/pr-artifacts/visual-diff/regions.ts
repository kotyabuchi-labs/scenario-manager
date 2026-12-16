import { isNil } from 'ramda';

/** 画像の中の、変わった箇所を囲む矩形（画素） */
type Region = { x: number; y: number; width: number; height: number };

/** 差の画素をまとめる升目の一辺（画素）。文字1つ分ほどの細かさで十分に囲める。 */
const CELL = 16;
/** この升目数までの隙間は、同じ箇所としてつなげる（行間やボタンの内側の余白で分かれないように）。 */
const GAP_CELLS = 2;
/** ピンを打つ箇所の上限。多すぎると番号が重なって読めないため、差の大きい順に残す。 */
const MAX_REGIONS = 9;
/** これ未満の画素数しか変わっていない箇所は、描画の揺れとしてピンを打たない。 */
const MIN_PIXELS = 4;

/** 差のマスク（pixelmatch の diffMask。変わった画素だけ不透明）から、升目ごとの差の画素数を数える。 */
const countCells = (mask: Uint8Array, width: number, height: number) => {
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const counts = new Uint32Array(columns * rows);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if ((mask[(y * width + x) * 4 + 3] ?? 0) > 0) {
        const cell = Math.floor(y / CELL) * columns + Math.floor(x / CELL);
        counts[cell] = (counts[cell] ?? 0) + 1;
      }
  return { counts, columns, rows };
};

/**
 * 差のマスクから、変わった箇所を矩形にまとめる。近い差は1つにつなげ、差の大きい順に
 * {@link MAX_REGIONS} 件まで残し、読む順（上から、同じ高さなら左から）に並べる。
 */
export const findRegions = (
  mask: Uint8Array,
  width: number,
  height: number,
): Region[] => {
  const { counts, columns, rows } = countCells(mask, width, height);
  const visited = new Uint8Array(counts.length);
  const found: Array<Region & { pixels: number }> = [];
  for (let start = 0; start < counts.length; start++) {
    if (visited[start] === 1 || counts[start] === 0) continue;
    visited[start] = 1;
    const queue = [start];
    let [left, top, right, bottom, pixels] = [columns, rows, 0, 0, 0];
    for (let cell = queue.pop(); !isNil(cell); cell = queue.pop()) {
      const column = cell % columns;
      const row = Math.floor(cell / columns);
      left = Math.min(left, column);
      top = Math.min(top, row);
      right = Math.max(right, column);
      bottom = Math.max(bottom, row);
      pixels += counts[cell] ?? 0;
      for (let dy = -GAP_CELLS; dy <= GAP_CELLS; dy++)
        for (let dx = -GAP_CELLS; dx <= GAP_CELLS; dx++) {
          const [nextColumn, nextRow] = [column + dx, row + dy];
          if (nextColumn < 0 || nextColumn >= columns) continue;
          if (nextRow < 0 || nextRow >= rows) continue;
          const next = nextRow * columns + nextColumn;
          if (visited[next] === 1 || counts[next] === 0) continue;
          visited[next] = 1;
          queue.push(next);
        }
    }
    if (pixels < MIN_PIXELS) continue;
    const x = left * CELL;
    const y = top * CELL;
    found.push({
      x,
      y,
      width: Math.min((right + 1) * CELL, width) - x,
      height: Math.min((bottom + 1) * CELL, height) - y,
      pixels,
    });
  }
  return found
    .sort((a, b) => b.pixels - a.pixels)
    .slice(0, MAX_REGIONS)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map(({ x, y, width: regionWidth, height: regionHeight }) => ({
      x,
      y,
      width: regionWidth,
      height: regionHeight,
    }));
};

export type { Region };
