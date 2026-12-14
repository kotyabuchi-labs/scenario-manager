import { steps } from './_components/ImportSteps';
import * as styles from './_components/styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { formField_container } from '@/components/elements/form-field/styles';
import { ScrollArea } from '@/components/elements/scroll-area';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function ScenarioImportLoading() {
  return (
    <SkeletonStatus
      label="配布ページからの読み込みを準備中"
      className={creationLayout.creationShell}
    >
      <div className={creationLayout.creationGrid}>
        <div className={creationLayout.creationSidebar}>
          <Skeleton width={100} height={20} withA11y={false} />
          <Skeleton width="min(248px, 100%)" height={26} withA11y={false} />
          <div className={creationLayout.creationToc}>
            <div className={styles.importSteps_list}>
              {steps.map(({ id }) => (
                <div key={id} className={styles.importSteps_item}>
                  <Skeleton width={24} height={24} withA11y={false} />
                  <Skeleton width="50%" withA11y={false} />
                </div>
              ))}
            </div>
          </div>
          <div className={creationLayout.creationHint}>
            <Skeleton width={120} height={18} withA11y={false} />
            <div className={styles.importSidebar_sites}>
              {['booth', 'talto'].map((site) => (
                <div key={site} className={styles.importSidebar_site}>
                  <Skeleton width={32} height={32} withA11y={false} />
                  <Skeleton width="65%" lines={2} withA11y={false} />
                </div>
              ))}
            </div>
            <Skeleton lines={3} withA11y={false} />
          </div>
        </div>
        <div className={creationLayout.creationWorkspaceSurface}>
          <ScrollArea
            className={styles.importWorkspace_scrollArea}
            scrollbar="hidden"
          >
            <div className={styles.importWorkspace_body}>
              <div className={styles.urlStep_card}>
                <div className={styles.urlStep_intro}>
                  <Skeleton
                    width="min(360px, 100%)"
                    height={26}
                    withA11y={false}
                  />
                  <Skeleton lines={2} withA11y={false} />
                </div>
                <div className={styles.urlStep_form}>
                  <div className={formField_container}>
                    <Skeleton width={104} height={16} withA11y={false} />
                    <Skeleton
                      variant="rectangle"
                      height={48}
                      withA11y={false}
                    />
                    <Skeleton width="75%" withA11y={false} />
                  </div>
                  <Skeleton
                    className={styles.urlStep_submit}
                    variant="rectangle"
                    height={44}
                    withA11y={false}
                  />
                </div>
                <hr className={styles.urlStep_divider} />
                <div className={styles.urlStep_manual}>
                  <Skeleton width="min(300px, 100%)" withA11y={false} />
                  <Skeleton width={180} height={44} withA11y={false} />
                </div>
              </div>
            </div>
          </ScrollArea>
        </div>
      </div>
    </SkeletonStatus>
  );
}
