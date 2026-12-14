import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FeedbackScreenshot } from './FeedbackScreenshot';

const screenshotUrl =
  '/api/feedback/screenshots/feedback-screenshots/report.png';
const imageAlt = '添付されたスクリーンショット';
const linkName = 'スクリーンショットを新しいタブで開く';

describe('FeedbackScreenshot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('添付画像を遅延読み込みし、リンクから新しいタブで開ける', () => {
    render(<FeedbackScreenshot url={screenshotUrl} />);

    const link = screen.getByRole('link', { name: linkName });
    expect(link).toHaveAttribute('href', screenshotUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');

    const image = within(link).getByAltText(imageAlt);
    expect(image).toHaveAttribute('src', screenshotUrl);
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('aria-hidden', 'true');
  });

  it('読み込みに失敗したら画像とリンクを代替文に置き換える', () => {
    render(<FeedbackScreenshot url={screenshotUrl} />);

    fireEvent.error(screen.getByAltText(imageAlt));

    expect(
      screen.getByText('スクリーンショットを表示できませんでした'),
    ).toBeVisible();
    expect(screen.queryByAltText(imageAlt)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('ハイドレーション前に読み込みが失敗していた画像も代替文に置き換える', () => {
    // 読み込みを終えたのに幅が 0 = 壊れた画像（error イベントは既に過ぎている）
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
      true,
    );
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
      0,
    );

    render(<FeedbackScreenshot url={screenshotUrl} />);

    expect(
      screen.getByText('スクリーンショットを表示できませんでした'),
    ).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('読み込み済みで幅のある画像はそのまま表示する', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(
      true,
    );
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
      1280,
    );

    render(<FeedbackScreenshot url={screenshotUrl} />);

    expect(screen.getByRole('link', { name: linkName })).toBeVisible();
  });
});
