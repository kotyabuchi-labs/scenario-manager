import { creationSections } from './creationSections';
import { creationSkeletonRoles } from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { SessionCardSkeleton } from '@/components/blocks/SessionCard';
import { ScrollArea } from '@/components/elements/scroll-area';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function NewSessionLoading() {
  return (
    <SkeletonStatus
      label="セッション作成を読み込み中"
      className={creationLayout.creationShell}
    >
      <div className={creationLayout.creationGrid}>
        <div className={creationLayout.creationSidebar}>
          <Skeleton width={100} height={20} withA11y={false} />
          <Skeleton width={152} height={24} withA11y={false} />
          <div className={creationLayout.creationToc}>
            <div className={creationLayout.creationSections}>
              {Object.values(creationSections).map(({ id }) => (
                <Skeleton key={id} width="85%" height={20} withA11y={false} />
              ))}
            </div>
          </div>
          <div className={creationLayout.creationHint}>
            <Skeleton width="85%" height={20} withA11y={false} />
            <Skeleton lines={3} withA11y={false} />
          </div>
        </div>

        <div className={creationLayout.creationWorkspaceSurface}>
          <div className={creationLayout.creationWorkspace}>
            <ScrollArea
              className={creationLayout.creationScrollArea}
              viewportClassName={creationLayout.creationScrollViewport}
              scrollbar="hidden"
            >
              <div className={creationLayout.creationSections}>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={72} height={20} withA11y={false} />
                  <Skeleton width={92} withA11y={false} />
                  <Skeleton variant="rectangle" height={48} withA11y={false} />
                  <Skeleton width={64} withA11y={false} />
                  <Skeleton variant="rectangle" height={112} withA11y={false} />
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={72} height={20} withA11y={false} />
                  <Skeleton variant="rectangle" height={72} withA11y={false} />
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={56} height={20} withA11y={false} />
                  <Skeleton width={124} withA11y={false} />
                  <div className={creationSkeletonRoles}>
                    {['keeper', 'player', 'spectator'].map((role) => (
                      <Skeleton
                        key={role}
                        variant="rectangle"
                        height={60}
                        withA11y={false}
                      />
                    ))}
                  </div>
                  <Skeleton width={108} withA11y={false} />
                  <Skeleton variant="rectangle" height={48} withA11y={false} />
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={160} height={20} withA11y={false} />
                  <Skeleton variant="rectangle" height={64} withA11y={false} />
                  <Skeleton variant="rectangle" height={48} withA11y={false} />
                  <Skeleton variant="rectangle" height={64} withA11y={false} />
                  <Skeleton variant="rectangle" height={64} withA11y={false} />
                </div>
              </div>
            </ScrollArea>
            <div className={creationLayout.creationSubmitBar}>
              <Skeleton
                variant="rectangle"
                width={88}
                height={44}
                withA11y={false}
              />
              <Skeleton
                variant="rectangle"
                width={164}
                height={44}
                withA11y={false}
              />
            </div>
            <div className={creationLayout.creationPreview}>
              <Skeleton width={120} height={20} withA11y={false} />
              <SessionCardSkeleton layout="stacked" hasDescription />
              <Skeleton width="72%" withA11y={false} />
            </div>
          </div>
        </div>
      </div>
    </SkeletonStatus>
  );
}
