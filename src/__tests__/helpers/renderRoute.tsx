import { render } from '@testing-library/react';
import { unstable_rethrow } from 'next/navigation';

import type { ComponentType, ReactNode } from 'react';

type ErrorPageProps = { error: unknown; retry: () => void };

/** サーバー側の画面を描く。取得の失敗を投げたら、Next.js と同じくそのルートの error.tsx を出す。 */
export const renderRoute = async (
  loadRoute: () => Promise<ReactNode>,
  ErrorPage: ComponentType<ErrorPageProps>,
) => {
  let page: ReactNode;
  // 描画中の例外は取得の失敗ではないので、ここでは受けない
  try {
    page = await loadRoute();
  } catch (error) {
    // notFound() や redirect() も取得の失敗ではない
    unstable_rethrow(error);
    page = <ErrorPage error={error} retry={() => {}} />;
  }
  return render(page);
};
