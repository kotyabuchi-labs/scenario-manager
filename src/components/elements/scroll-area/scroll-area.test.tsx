import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ScrollArea } from './scroll-area';

/** viewportRef で受け取ったスクロール要素を返す */
const renderScrollArea = () => {
  const result: { viewport: HTMLDivElement | null } = { viewport: null };
  render(
    <ScrollArea
      className="outer"
      viewportClassName="inner"
      viewportRef={(element) => {
        result.viewport = element;
      }}
    >
      <p>中身</p>
    </ScrollArea>,
  );
  if (!result.viewport) throw new Error('スクロール要素を受け取れていない');
  return result.viewport;
};

/** jsdom はレイアウトを計算しないため、大きさとスクロール位置を与えてスクロールを起こす */
const scrollTo = (element: HTMLElement, scrollTop: number) => {
  element.scrollTop = scrollTop;
  fireEvent.scroll(element);
};

describe('ScrollArea', () => {
  it('中身を描画し、スクロール要素を viewportRef で受け取れる', () => {
    const viewport = renderScrollArea();

    expect(viewport).toContainElement(screen.getByText('中身'));
  });

  it('外枠とスクロール要素にそれぞれクラスを当てられる', () => {
    const viewport = renderScrollArea();

    expect(viewport).toHaveClass('inner');
    expect(viewport.parentElement).toHaveClass('outer');
  });

  it('中身が収まっているときは、どちらの端もぼかす対象にしない', () => {
    const viewport = renderScrollArea();

    expect(viewport).toHaveAttribute('data-can-scroll-up', 'false');
    expect(viewport).toHaveAttribute('data-can-scroll-down', 'false');
  });

  it('スクロール位置に応じて、続きがある側の端をぼかす対象にする', async () => {
    const viewport = renderScrollArea();
    Object.defineProperty(viewport, 'scrollHeight', { value: 1000 });
    Object.defineProperty(viewport, 'clientHeight', { value: 300 });

    // 先頭: 下にだけ続きがある
    scrollTo(viewport, 0);
    await waitFor(() => {
      expect(viewport).toHaveAttribute('data-can-scroll-up', 'false');
      expect(viewport).toHaveAttribute('data-can-scroll-down', 'true');
    });

    // 途中: 上下に続きがある
    scrollTo(viewport, 350);
    await waitFor(() => {
      expect(viewport).toHaveAttribute('data-can-scroll-up', 'true');
      expect(viewport).toHaveAttribute('data-can-scroll-down', 'true');
    });

    // 末尾: 上にだけ続きがある（小数ピクセルのずれ 1px は端とみなす）
    scrollTo(viewport, 699);
    await waitFor(() => {
      expect(viewport).toHaveAttribute('data-can-scroll-up', 'true');
      expect(viewport).toHaveAttribute('data-can-scroll-down', 'false');
    });
  });
});
