import { useEffect, useState } from 'react';
import { getRouter } from '@storybook/nextjs-vite/navigation.mock';

import type { PropsWithChildren } from 'react';

/** Story の中では画面を移れないので、移ろうとした先をテストから見えるようにする。 */
export const MoveTracker = ({ children }: PropsWithChildren) => {
  const [movedTo, setMovedTo] = useState('');

  useEffect(() => {
    const { push, replace } = getRouter();
    push.mockImplementation((href: string) => setMovedTo(href));
    replace.mockImplementation((href: string) => setMovedTo(href));
  }, []);

  return (
    <div data-testid="move-tracker" data-moved-to={movedTo}>
      {children}
    </div>
  );
};
