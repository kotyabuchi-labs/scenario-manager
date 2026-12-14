import { isNil } from 'ramda';

import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import { SessionShell } from '../_components/SessionShell';

import type { ComponentProps } from 'react';

type SessionBrowseStoryFrameProps = ComponentProps<typeof SessionShell> & {
  user: Exclude<ComponentProps<typeof PageStoryFrame>['user'], undefined>;
  searchParams?: ComponentProps<typeof PageStoryFrame>['searchParams'];
};

/** ページ全体の Story で共通レイアウトとセッションの2ペインを組み合わせる。 */
export const SessionBrowseStoryFrame = ({
  basePath,
  user,
  searchParams,
  list,
  children,
}: SessionBrowseStoryFrameProps) => (
  <PageStoryFrame
    user={user}
    {...(isNil(searchParams) ? {} : { searchParams })}
  >
    <SessionShell basePath={basePath} list={list}>
      {children}
    </SessionShell>
  </PageStoryFrame>
);
