import { isNil } from 'ramda';

import type { FeedbackFormValues } from './schema';

/** 投稿と一緒に、送信元のページ・ブラウザの情報と、開いていた画面の版を付ける。 */
export const toFeedbackFormData = ({
  category,
  title,
  description,
  screenshot,
}: FeedbackFormValues) => {
  const formData = new FormData();
  formData.set('category', category);
  formData.set('title', title);
  formData.set('description', description);
  formData.set('pageUrl', window.location.href);
  formData.set(
    'browserInfo',
    `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`,
  );
  // ビルドのときに画面のコードへ埋め込まれる。サーバーの版ではなく、送る人が開いている画面の版になる
  const appVersion = process.env.NEXT_PUBLIC_APP_VERSION;
  if (!isNil(appVersion)) formData.set('appVersion', appVersion);
  if (!isNil(screenshot)) formData.set('screenshot', screenshot);
  return formData;
};
