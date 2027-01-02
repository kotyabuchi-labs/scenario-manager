import { useSuspenseQuery } from '@tanstack/react-query';
import { notFound, useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { scenarioDetailQuery } from '../detailQuery';
import { getScenarioDetailSections } from '../sections';
import { ScenarioDetailPanel } from './ScenarioDetailPanel';

import { api } from '@/lib/api/client';
import { save } from '@/lib/api/save';

type ScenarioDetailViewProps = {
  id: string;
};

/** 詳細ペインに渡す表示データと操作を組み立てる。 */
export const ScenarioDetailView = ({ id }: ScenarioDetailViewProps) => {
  const router = useRouter();
  const { data: viewModel } = useSuspenseQuery(scenarioDetailQuery(id));
  if (isNil(viewModel)) notFound();

  const sections = getScenarioDetailSections(viewModel.scenario);

  return (
    <ScenarioDetailPanel
      {...viewModel}
      sections={sections}
      onSetFavorite={(isFavorite) =>
        save(
          api.scenarios[':scenarioId'].favorite.$put({
            param: { scenarioId: id },
            json: { isFavorite },
          }),
          { refetch: router },
        )
      }
      onSetPlayed={(isPlayed) =>
        save(
          api.scenarios[':scenarioId'].played.$put({
            param: { scenarioId: id },
            json: { isPlayed },
          }),
          { refetch: router },
        )
      }
    />
  );
};
