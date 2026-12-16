import { isNil } from 'ramda';

import { compareScreenshots } from './compare';
import { resolveViewport } from './resolveViewport';

import type {
  Browser,
  BrowserContext,
  Page,
  PageScreenshotOptions,
} from 'playwright';
import type { Viewport } from './resolveViewport';

type Shot = {
  viewport: Viewport;
  /** 比較に使う可逆の画像 */
  png: Buffer;
  /** HTML に埋め込む画像 */
  jpeg: Buffer;
};

type CaptureResult =
  | { status: 'captured'; shot: Shot }
  | { status: 'failed'; reason: string; viewport: Viewport | null };

/** 現在時刻を使う部品が撮るたびに変わらないよう、時計を固定する。 */
const FIXED_TIME = new Date('2026-01-15T03:00:00.000Z');
/** ページ全体を撮るときの高さの上限。 */
export const MAX_HEIGHT = 3000;
const RENDER_TIMEOUT_MS = 30_000;
const JPEG_QUALITY = 75;
const JPEG_FALLBACK_QUALITY = 50;
/** 1枚の上限。超えたら画質を下げて撮り直す。 */
const MAX_JPEG_BYTES = 200 * 1024;
const DONE_PHASES = ['finished', 'errored', 'aborted'];
/** 続けて撮った2枚が一致するまで撮り直す回数の上限。 */
const MAX_STABLE_ATTEMPTS = 5;

type RenderState = {
  phase: string | null;
  storyGlobals: unknown;
  viewportParameters: unknown;
  hasErrorDisplay: boolean;
};

/** preview の今の描画の段と、画面の大きさを決めるのに要る値だけを読む（関数を含む parameters は渡せない）。 */
const readRenderState = (page: Page) =>
  page.evaluate((): RenderState => {
    const preview = (
      window as unknown as {
        __STORYBOOK_PREVIEW__?: {
          currentRender?: {
            phase?: string;
            story?: {
              storyGlobals?: unknown;
              parameters?: { viewport?: unknown };
            };
          };
        };
      }
    ).__STORYBOOK_PREVIEW__;
    const render = preview?.currentRender;
    return {
      phase: render?.phase ?? null,
      storyGlobals: JSON.parse(
        JSON.stringify(render?.story?.storyGlobals ?? {}),
      ),
      viewportParameters: JSON.parse(
        JSON.stringify(render?.story?.parameters?.viewport ?? {}),
      ),
      hasErrorDisplay: document.body.classList.contains('sb-show-errordisplay'),
    };
  });

const waitForRender = async (page: Page): Promise<RenderState> => {
  await page.waitForFunction(
    (phases) => {
      const phase = (
        window as unknown as {
          __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } };
        }
      ).__STORYBOOK_PREVIEW__?.currentRender?.phase;
      return phase !== undefined && phases.includes(phase);
    },
    DONE_PHASES,
    { timeout: RENDER_TIMEOUT_MS },
  );
  return readRenderState(page);
};

/** レイアウトとフォントが落ち着くのを待つ。 */
const settle = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });

type Frame = { options: PageScreenshotOptions; png: Buffer };

/** 今のページの高さ（上限まで）で、ページ全体を撮る。 */
const takeFrame = async (page: Page, width: number): Promise<Frame> => {
  await settle(page);
  const height = Math.min(
    MAX_HEIGHT,
    await page.evaluate(() => document.documentElement.scrollHeight),
  );
  const options: PageScreenshotOptions = {
    fullPage: true,
    clip: { x: 0, y: 0, width, height },
    animations: 'disabled',
  };
  return { options, png: await page.screenshot({ ...options, type: 'png' }) };
};

/**
 * 続けて撮った2枚が比較で「差なし」になるまで撮り直す（Playwright の toHaveScreenshot と同じ考え方）。
 * 角の描画などで毎回数画素だけ揺れるため、バイト一致ではなく比較と同じ許容で判定する。
 * 描画の終わった直後に遅れて出る変化（画面の大きさを変えた後のレイアウト・遅れて届く画像など）を拾わないため。
 */
const takeStableFrame = async (
  page: Page,
  width: number,
): Promise<Frame | null> => {
  let previous = await takeFrame(page, width);
  for (let attempt = 1; attempt < MAX_STABLE_ATTEMPTS; attempt += 1) {
    const current = await takeFrame(page, width);
    if (compareScreenshots(previous.png, current.png).status === 'unchanged')
      return current;
    previous = current;
  }
  return null;
};

/**
 * 1つの Story を撮る。Storybook の外への通信は止め、時計・アニメーションを固定して、
 * 同じ内容なら同じ画像になるようにする。
 */
const captureOnPage = async (
  page: Page,
  baseUrl: string,
  storyId: string,
): Promise<CaptureResult> => {
  await page.goto(
    `${baseUrl}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`,
  );
  let state: RenderState;
  try {
    state = await waitForRender(page);
  } catch {
    return {
      status: 'failed',
      reason: `${RENDER_TIMEOUT_MS / 1000} 秒以内に描画が終わらなかった`,
      viewport: null,
    };
  }
  const viewport = resolveViewport({
    storyGlobals: state.storyGlobals,
    parameters: { viewport: state.viewportParameters },
  });
  if (state.phase !== 'finished' || state.hasErrorDisplay)
    return {
      status: 'failed',
      reason:
        state.phase === 'finished'
          ? '描画でエラーになった'
          : `描画が ${state.phase ?? '不明'} で終わった（play の失敗など）`,
      viewport,
    };

  await page.setViewportSize({
    width: viewport.width,
    height: viewport.height,
  });
  const frame = await takeStableFrame(page, viewport.width);
  if (isNil(frame))
    return {
      status: 'failed',
      reason: `${MAX_STABLE_ATTEMPTS} 回撮っても画面が落ち着かなかった`,
      viewport,
    };
  const { options, png } = frame;
  let jpeg = await page.screenshot({
    ...options,
    type: 'jpeg',
    quality: JPEG_QUALITY,
  });
  if (jpeg.length > MAX_JPEG_BYTES)
    jpeg = await page.screenshot({
      ...options,
      type: 'jpeg',
      quality: JPEG_FALLBACK_QUALITY,
    });
  return { status: 'captured', shot: { viewport, png, jpeg } };
};

/** Story ごとに新しい context で撮る（前の Story の状態を持ち越さない）。 */
export const captureStory = async (
  browser: Browser,
  baseUrl: string,
  storyId: string,
): Promise<CaptureResult> => {
  let context: BrowserContext | null = null;
  try {
    context = await browser.newContext({
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
    });
    await context.clock.setFixedTime(FIXED_TIME);
    const origin = new URL(baseUrl).origin;
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    const page = await context.newPage();
    return await captureOnPage(page, baseUrl, storyId);
  } catch (error) {
    // ブラウザーが落ちたときも、この Story を撮れなかったとして残りを続ける
    return {
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error),
      viewport: null,
    };
  } finally {
    await context?.close().catch(() => undefined);
  }
};

export type { CaptureResult, Shot };
