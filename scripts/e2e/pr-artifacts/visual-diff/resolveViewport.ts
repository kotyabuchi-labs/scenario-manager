import { isNil } from 'ramda';
import { z } from 'zod';

type Viewport = { width: number; height: number; label: string };

/** viewport を指定していない Story の大きさ。 */
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 800;
export const DEFAULT_VIEWPORT: Viewport = {
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
  label: `既定 ${DEFAULT_WIDTH} × ${DEFAULT_HEIGHT}`,
};

const PIXEL_PATTERN = /^(\d+)px$/;

const viewportOptionSchema = z.object({
  name: z.string(),
  styles: z.object({ width: z.string(), height: z.string() }),
});

const inputSchema = z.object({
  storyGlobals: z
    .object({
      viewport: z
        .object({ value: z.string(), isRotated: z.boolean().optional() })
        .optional(),
    })
    .catch({}),
  parameters: z
    .object({
      viewport: z
        .object({
          options: z.record(z.string(), z.unknown()).optional(),
          defaultViewport: z.string().optional(),
        })
        .optional(),
    })
    .catch({}),
});

const toPixels = (value: string): number | null => {
  const match = PIXEL_PATTERN.exec(value);
  return isNil(match?.[1]) ? null : Number(match[1]);
};

/**
 * Story を撮る画面の大きさを決める。`iframe.html` に globals を渡しても preview は大きさを変えない
 * （縮めるのは manager）ため、撮る側で Story の globals と parameters から解決して合わせる。
 * 入力はブラウザーで読み込んだ Story の `storyGlobals` と `parameters`。
 */
export const resolveViewport = (input: {
  storyGlobals: unknown;
  parameters: unknown;
}): Viewport => {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return DEFAULT_VIEWPORT;
  const { storyGlobals, parameters } = parsed.data;
  const name =
    storyGlobals.viewport?.value ?? parameters.viewport?.defaultViewport;
  if (isNil(name)) return DEFAULT_VIEWPORT;
  const option = viewportOptionSchema.safeParse(
    parameters.viewport?.options?.[name],
  );
  if (!option.success) return DEFAULT_VIEWPORT;
  const width = toPixels(option.data.styles.width);
  const height = toPixels(option.data.styles.height);
  if (isNil(width) || isNil(height)) return DEFAULT_VIEWPORT;
  return storyGlobals.viewport?.isRotated === true
    ? { width: height, height: width, label: `${option.data.name}（横）` }
    : { width, height, label: option.data.name };
};

export type { Viewport };
