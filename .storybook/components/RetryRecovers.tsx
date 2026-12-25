import { startTransition, useRef, useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useRouter } from 'next/navigation';

import { waitForMockAction } from '../mocks/actionDelay';

type RetryRecoversProps = {
  failed: React.ReactNode;
  recovered: React.ReactNode;
};

/** 「再試行」の1回目はもう一度失敗し、2回目でサーバーから取り直せた画面に変わる。 */
export const RetryRecovers = ({ failed, recovered }: RetryRecoversProps) => {
  const router = useRouter();
  const hasRetried = useRef(false);
  const [isRecovered, setIsRecovered] = useState(false);

  const refresh = () => {
    if (hasRetried.current) {
      setIsRecovered(true);
      return;
    }
    hasRetried.current = true;
    startTransition(() => waitForMockAction());
  };

  return (
    <AppRouterContext value={{ ...router, refresh }}>
      {isRecovered ? recovered : failed}
    </AppRouterContext>
  );
};
