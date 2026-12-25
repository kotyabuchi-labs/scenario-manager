import '@testing-library/jest-dom/vitest';
import * as a11yAddonAnnotations from '@storybook/addon-a11y/preview';
import { setProjectAnnotations } from '@storybook/react';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll, vi } from 'vitest';

import * as projectAnnotations from './preview';

// ResizeObserver mock for jsdom
const ResizeObserverMock = vi.fn(function ResizeObserver() {
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
});
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

// scrollTo mock for jsdom (Ark UIのzag-jsが使用)
Element.prototype.scrollTo = vi.fn();

// jsdom に無い matchMedia を補う。どのクエリにも一致しない。
// テストが vi.resetAllMocks() を呼んでも消えないよう、vi.fn にしない
const noop = () => undefined;
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: noop,
    removeListener: noop,
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: () => false,
  }),
});

// vi.useFakeTimers() を使うテストの後始末でも実際に待てるよう、差し替えられる前のものを持つ
const realSetTimeout = globalThis.setTimeout;
const waitForZeroDelayTimers = () =>
  new Promise((resolve) => realSetTimeout(resolve, 0));

// テスト間でDOMをクリーンアップ
afterEach(async () => {
  cleanup();
  // 開いたダイアログを片付けると、zag-js がフォーカスを戻す処理を setTimeout(0) で予約する。
  // それがファイルの最後のテストだと、jsdom が消えたあとに動いて
  // 「document is not defined」で落ちることがあるので、動き終わるまで待つ。
  // 予約は cleanup() のあとのマイクロタスクで入るので、1回目で予約が出そろうのを、2回目でその実行を待つ
  await waitForZeroDelayTimers();
  await waitForZeroDelayTimers();
});

// composeStories使用時にStorybook設定を適用するために必要
// More info at: https://storybook.js.org/docs/api/portable-stories/portable-stories-vitest#setprojectannotations
const project = setProjectAnnotations([
  a11yAddonAnnotations,
  projectAnnotations,
]);

beforeAll(project.beforeAll);
