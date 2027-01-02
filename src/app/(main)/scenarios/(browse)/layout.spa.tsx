import { Suspense } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { isNil } from 'ramda';

import { ScenarioCardSkeletonGrid } from '../_components/ScenarioCardSkeletonGrid';
import { ScenarioMasterError } from '../_components/ScenarioMasterError';
import { ScenarioShell } from '../_components/ScenarioShell';
import { ScenariosContent } from '../_components/ScenariosContent';
import * as styles from '../_components/styles';
import { scenarioMastersQuery } from '../mastersQuery';

import type { PropsWithChildren } from 'react';

export const queries = () => [scenarioMastersQuery];

export default function ScenarioBrowseLayout({ children }: PropsWithChildren) {
  const { data: masters } = useSuspenseQuery(scenarioMastersQuery);

  return (
    <ScenarioShell
      list={
        <div className={styles.pageContainer}>
          {!isNil(masters) ? (
            <Suspense fallback={<ScenarioCardSkeletonGrid />}>
              <ScenariosContent systems={masters.systems} tags={masters.tags} />
            </Suspense>
          ) : (
            <ScenarioMasterError />
          )}
        </div>
      }
    >
      {children}
    </ScenarioShell>
  );
}
