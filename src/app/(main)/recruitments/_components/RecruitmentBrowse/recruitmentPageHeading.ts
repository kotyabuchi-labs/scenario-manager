import type { ComponentProps } from 'react';
import type { SessionPagePanel } from '../../../sessions/_components/SessionPagePanel';

export const RECRUITMENT_PAGE_HEADING = {
  title: '募集',
  description: '参加するセッションを見つける',
} satisfies Pick<
  ComponentProps<typeof SessionPagePanel>,
  'title' | 'description'
>;
