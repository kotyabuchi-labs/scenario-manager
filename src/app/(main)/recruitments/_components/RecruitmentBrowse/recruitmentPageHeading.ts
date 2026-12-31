import type { ComponentProps } from 'react';
import type { SessionPagePanel } from '../../../sessions/_components/SessionPagePanel';

export const RECRUITMENT_PAGE_HEADING = {
  title: '募集',
} satisfies Pick<ComponentProps<typeof SessionPagePanel>, 'title'>;
