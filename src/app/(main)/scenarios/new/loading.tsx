import { ScenarioCardSkeleton } from '../_components/ScenarioCardSkeleton';
import { thumbnailField } from '../_components/ScenarioFormFields/styles';
import * as styles from './_components/styles';
import { creationSections } from './creationSections';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { formField_container } from '@/components/elements/form-field/styles';
import { ScrollArea } from '@/components/elements/scroll-area';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function ScenarioNewLoading() {
  return (
    <SkeletonStatus
      label="シナリオ登録を読み込み中"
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
            <Skeleton lines={2} withA11y={false} />
            <Skeleton variant="rectangle" height={44} withA11y={false} />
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
                  <Skeleton width={56} height={20} withA11y={false} />
                  <div className={styles.basicMain}>
                    <div className={thumbnailField}>
                      <div className={formField_container}>
                        <Skeleton width={96} withA11y={false} />
                        <Skeleton
                          variant="rectangle"
                          height={150}
                          withA11y={false}
                        />
                        <Skeleton width="85%" withA11y={false} />
                      </div>
                    </div>
                    <div className={styles.basicFields}>
                      <div className={formField_container}>
                        <Skeleton width={88} withA11y={false} />
                        <Skeleton
                          variant="rectangle"
                          height={48}
                          withA11y={false}
                        />
                      </div>
                      <div className={styles.basicDetails}>
                        {['system', 'author'].map((field) => (
                          <div key={field} className={formField_container}>
                            <Skeleton width={80} withA11y={false} />
                            <Skeleton
                              variant="rectangle"
                              height={48}
                              withA11y={false}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className={formField_container}>
                    <Skeleton width={144} withA11y={false} />
                    <div className={styles.skeletonHandoutOptions}>
                      {['none', 'public', 'secret'].map((option) => (
                        <Skeleton
                          key={option}
                          variant="rectangle"
                          height={64}
                          withA11y={false}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={100} height={20} withA11y={false} />
                  <Skeleton variant="rectangle" height={112} withA11y={false} />
                  <Skeleton width="72%" height={28} withA11y={false} />
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={96} height={20} withA11y={false} />
                  <div className={styles.playConditions}>
                    {['players', 'playtime'].map((field) => (
                      <div key={field} className={formField_container}>
                        <Skeleton width={80} withA11y={false} />
                        <Skeleton
                          variant="rectangle"
                          height={48}
                          withA11y={false}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className={creationLayout.creationSection}>
                  <Skeleton width={56} height={20} withA11y={false} />
                  <Skeleton width={72} withA11y={false} />
                  <Skeleton variant="rectangle" height={48} withA11y={false} />
                </div>
              </div>
            </ScrollArea>

            <div className={styles.submitBar}>
              <Skeleton
                variant="rectangle"
                width={88}
                height={44}
                withA11y={false}
              />
              <Skeleton
                variant="rectangle"
                width={112}
                height={44}
                withA11y={false}
              />
            </div>
            <div className={creationLayout.creationPreview}>
              <Skeleton width={120} height={20} withA11y={false} />
              <ScenarioCardSkeleton />
              <Skeleton width="72%" withA11y={false} />
            </div>
          </div>
        </div>
      </div>
    </SkeletonStatus>
  );
}
