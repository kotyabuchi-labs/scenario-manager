import { afterEach, describe, expect, it, vi } from 'vitest';

import { drawOutline } from './drawOutline';

const makeCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const strokes: { width: number; dash: number[] }[] = [];
  const context = {
    lineWidth: 0,
    dash: [] as number[],
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    roundRect:
      vi.fn<
        (x: number, y: number, w: number, h: number, radius: number) => void
      >(),
    setLineDash(dash: number[]) {
      this.dash = dash;
    },
    stroke() {
      strokes.push({ width: this.lineWidth, dash: this.dash });
    },
  };
  vi.spyOn(canvas, 'getContext').mockReturnValue(
    context as unknown as ReturnType<typeof canvas.getContext>,
  );
  const draw = (
    box: { x: number; y: number; width: number; height: number },
    scale = 1,
  ) => {
    drawOutline(canvas, box, 8, scale);
    const [x = 0, y = 0, w = 0, h = 0, radius = 0] =
      context.roundRect.mock.lastCall ?? [];
    return { left: x, top: y, right: x + w, bottom: y + h, radius };
  };
  return { draw, strokes };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('drawOutline', () => {
  it('白い縁の上に破線を重ね、縁も要素に重ねない', () => {
    const { draw, strokes } = makeCanvas(720, 320);
    const line = draw({ x: 300, y: 140, width: 100, height: 40 });
    const [halo, dashed] = strokes;
    expect(halo?.dash).toEqual([]);
    expect(dashed?.dash).toHaveLength(2);
    expect(halo?.width ?? 0).toBeGreaterThan(dashed?.width ?? 0);

    const half = (halo?.width ?? 0) / 2;
    expect(line.left + half).toBeLessThan(300);
    expect(line.top + half).toBeLessThan(140);
    expect(line.right - half).toBeGreaterThan(400);
    expect(line.bottom - half).toBeGreaterThan(180);
    expect(line.radius).toBeGreaterThan(8);
  });

  it('画像の端まである要素では、縁が切れないように内側へ寄せる', () => {
    const { draw, strokes } = makeCanvas(780, 1000);
    // 2倍で描いた 390×500 の画像
    const line = draw({ x: 0, y: 0, width: 390, height: 500 }, 2);
    const half = (strokes[0]?.width ?? 0) / 2;
    expect(line.left - half).toBeGreaterThanOrEqual(0);
    expect(line.top - half).toBeGreaterThanOrEqual(0);
    expect(line.right + half).toBeLessThanOrEqual(390);
    expect(line.bottom + half).toBeLessThanOrEqual(500);
  });

  it('大きく縮めて見せる画像ほど、破線を太くする', () => {
    const small = makeCanvas(720, 320);
    small.draw({ x: 300, y: 140, width: 100, height: 40 });
    const large = makeCanvas(1440, 900);
    large.draw({ x: 300, y: 140, width: 100, height: 40 });
    expect(large.strokes[1]?.width ?? 0).toBeGreaterThan(
      small.strokes[1]?.width ?? 0,
    );
  });
});
