import type { z } from 'zod';
import type { FeedbackFormValues, feedbackPostFormSchema } from './schema';

/**
 * 投稿と一緒に、送信元のページ・ブラウザの情報と、開いていた画面の版を付ける。undefined の項目は送られない。
 * 要素の画像は JSON に入らないので、別のファイルで送る。
 */
export const toFeedbackPostForm = (
  { screenshot, element, ...text }: FeedbackFormValues,
  feedbackId: string,
): z.input<typeof feedbackPostFormSchema> => ({
  ...text,
  feedbackId,
  pageUrl: window.location.href,
  browserInfo: `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`,
  // ビルドのときに画面のコードへ埋め込まれる。サーバーの版ではなく、送る人が開いている画面の版になる
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION,
  screenshot: screenshot ?? undefined,
  element: JSON.stringify(element ?? null),
  elementImage: element?.image ?? undefined,
});
