import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { FeedbackShell } from '../_components/FeedbackShell';

import type { ComponentProps } from 'react';

type FeedbackStoryFrameProps = ComponentProps<typeof FeedbackShell> & {
  searchParams: string;
  user?: ComponentProps<typeof PageStoryFrame>['user'];
};

/** 一覧の Story を実画面と同じアプリと2ペインの外枠に載せる。 */
export const FeedbackStoryFrame = ({
  searchParams,
  list,
  children,
  user = pageStoryUser,
}: FeedbackStoryFrameProps) => (
  <PageStoryFrame searchParams={searchParams} user={user}>
    <FeedbackShell list={list}>{children}</FeedbackShell>
  </PageStoryFrame>
);
