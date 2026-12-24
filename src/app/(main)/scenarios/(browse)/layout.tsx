import { Suspense } from 'react';

import { ScenarioCardSkeletonGrid } from '../_components/ScenarioCardSkeletonGrid';
import { ScenarioShell } from '../_components/ScenarioShell';
import { ScenariosContent } from '../_components/ScenariosContent';
import * as styles from '../_components/styles';
import { getAllSystems, getAllTags } from '../adapter';

import { getAppLogger } from '@/lib/logger';

import type { PropsWithChildren } from 'react';

export default async function ScenarioBrowseLayout({
  children,
}: PropsWithChildren) {
  const [systems, tags] = await Promise.all([getAllSystems(), getAllTags()]);
  const logger = getAppLogger(['app', 'scenarios']);

  if (!systems.success) {
    logger.error`Systems fetch error: ${systems.error}`;
  }
  if (!tags.success) {
    logger.error`Tags fetch error: ${tags.error}`;
  }

  return (
    <ScenarioShell
      list={
        <div className={styles.pageContainer}>
          {systems.success && tags.success ? (
            <Suspense fallback={<ScenarioCardSkeletonGrid />}>
              <ScenariosContent systems={systems.data} tags={tags.data} />
            </Suspense>
          ) : (
            <div className={styles.scenarioListEmpty}>
              <span className={styles.scenarioListEmptyText}>
                システムとタグの一覧を取得できませんでした
              </span>
            </div>
          )}
        </div>
      }
    >
      {children}
    </ScenarioShell>
  );
}
