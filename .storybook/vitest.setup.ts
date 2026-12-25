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

// テスト間でDOMをクリーンアップ
afterEach(() => {
  cleanup();
});

// composeStories使用時にStorybook設定を適用するために必要
// More info at: https://storybook.js.org/docs/api/portable-stories/portable-stories-vitest#setprojectannotations
const project = setProjectAnnotations([
  a11yAddonAnnotations,
  projectAnnotations,
]);

beforeAll(project.beforeAll);
