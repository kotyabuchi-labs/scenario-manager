import * as styles from './_components/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { Skeleton, SkeletonStatus } from '@/components/elements/skeleton';
import {
  settings_editor,
  settings_grid,
  settings_section,
  settings_sections,
  settings_shell,
} from '@/styles/settingsPage';

export default function SettingsLoading() {
  return (
    <SkeletonStatus label="アプリ設定を読み込み中" className={settings_shell}>
      <div className={settings_grid}>
        <div className={styles.toc}>
          <Skeleton width={128} height={28} withA11y={false} />
          <div className={styles.toc_nav}>
            <Skeleton lines={3} height={24} withA11y={false} />
          </div>
        </div>
        <div className={settings_editor}>
          <BrowsePanel layout="list">
            <div className={settings_sections}>
              <div className={settings_section}>
                <Skeleton width="60%" height={28} withA11y={false} />
              </div>
              <div className={settings_section}>
                <Skeleton width={160} height={28} withA11y={false} />
                {['dm', 'channel-templates'].map((item) => (
                  <Skeleton
                    key={item}
                    width="60%"
                    height={24}
                    withA11y={false}
                  />
                ))}
              </div>
              <div className={settings_section}>
                <Skeleton width={120} height={20} withA11y={false} />
                <div>
                  {['login', 'role', 'registeredDate'].map((item) => (
                    <div className={styles.account_row} key={item}>
                      <Skeleton width={80} withA11y={false} />
                      <Skeleton width="60%" withA11y={false} />
                    </div>
                  ))}
                </div>
                <Skeleton
                  variant="rectangle"
                  width={112}
                  height={36}
                  withA11y={false}
                />
              </div>
            </div>
          </BrowsePanel>
        </div>
      </div>
    </SkeletonStatus>
  );
}
