import * as panelStyles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import {
  formFooter,
  formFooter_actions,
} from '@/components/blocks/FormFooter/styles';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';
import {
  settings_grid,
  settings_section,
  settings_sections,
  settings_shell,
} from '@/styles/settingsPage';

export default function ProfileLoading() {
  return (
    <SkeletonStatus
      label="プロフィール設定を読み込み中"
      className={settings_shell}
    >
      <div className={settings_grid}>
        <BrowsePanel layout="list">
          <div className={panelStyles.preview_body}>
            <Skeleton width="80%" height={24} withA11y={false} />
            <Skeleton width="65%" withA11y={false} />
            <div className={panelStyles.preview_card}>
              <Skeleton variant="circle" width={64} withA11y={false} />
              <Skeleton width="65%" withA11y={false} />
              <Skeleton width="45%" withA11y={false} />
              <Skeleton lines={2} withA11y={false} />
            </div>
            <Skeleton variant="rectangle" height={40} withA11y={false} />
            <Skeleton lines={2} withA11y={false} />
          </div>
        </BrowsePanel>
        <BrowsePanel
          layout="list"
          overlay={
            <div className={formFooter}>
              <Skeleton width="40%" withA11y={false} />
              <div className={formFooter_actions}>
                <Skeleton
                  variant="rectangle"
                  width={112}
                  height={40}
                  withA11y={false}
                />
                <Skeleton
                  variant="rectangle"
                  width={96}
                  height={44}
                  withA11y={false}
                />
              </div>
            </div>
          }
        >
          <div className={settings_sections}>
            <section className={settings_section}>
              <Skeleton width={120} height={20} withA11y={false} />
              <div className={panelStyles.form_fields}>
                {['nickname', 'userName'].map((field) => (
                  <div className={panelStyles.field} key={field}>
                    <Skeleton width={72} withA11y={false} />
                    <Skeleton
                      variant="rectangle"
                      height={44}
                      withA11y={false}
                    />
                    <Skeleton width="85%" withA11y={false} />
                  </div>
                ))}
              </div>
              <div className={panelStyles.field}>
                <Skeleton width={72} withA11y={false} />
                <Skeleton variant="rectangle" height={120} withA11y={false} />
              </div>
            </section>
          </div>
        </BrowsePanel>
      </div>
    </SkeletonStatus>
  );
}
