import { usePathname } from './next/navigation';
import { RedirectBoundary } from './RedirectBoundary';
import { useTitleAnnouncement } from './titleAnnouncement';
import { useScreenInput } from './useScreenInput';

import type { PageModule } from './screens';

type PageFrameProps = Pick<PageModule, 'Metadata'> & {
  Page: PageModule['default'];
};

/** 題名と中身を一緒に出す。 */
export const PageFrame = ({ Metadata, Page }: PageFrameProps) => {
  const input = useScreenInput();
  useTitleAnnouncement(usePathname());
  return (
    <RedirectBoundary>
      <Metadata {...input} />
      <Page {...input} />
    </RedirectBoundary>
  );
};
