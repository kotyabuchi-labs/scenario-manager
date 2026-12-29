import * as panelStyles from './_components/styles';
import { profileGrid, profileShell } from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';

export default function ProfileLoading() {
  return (
    <SkeletonStatus
      label="プロフィール設定を読み込み中"
      className={profileShell}
    >
      <div className={profileGrid}>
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
            <div className={panelStyles.footer}>
              <Skeleton width="40%" withA11y={false} />
              <div className={panelStyles.footer_actions}>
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
          <div className={panelStyles.form_sections}>
            <section className={panelStyles.form_section}>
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
            <section className={panelStyles.form_section}>
              <Skeleton width={120} height={20} withA11y={false} />
              <Skeleton variant="rectangle" height={68} withA11y={false} />
              <Skeleton width="70%" withA11y={false} />
            </section>
            <section className={panelStyles.form_section}>
              <Skeleton width={120} height={20} withA11y={false} />
              <div>
                {['login', 'role', 'registeredDate'].map((item) => (
                  <div className={panelStyles.account_row} key={item}>
                    <Skeleton width={80} withA11y={false} />
                    <Skeleton width="60%" withA11y={false} />
                  </div>
                ))}
              </div>
              <div className={panelStyles.account_actions}>
                <Skeleton width="55%" withA11y={false} />
                <Skeleton
                  variant="rectangle"
                  width={96}
                  height={40}
                  withA11y={false}
                />
              </div>
            </section>
          </div>
        </BrowsePanel>
      </div>
    </SkeletonStatus>
  );
}
