import { notFound } from 'next/navigation';
import { isNil } from 'ramda';

import {
  setFavoriteForCurrentUserAction,
  togglePlayedForCurrentUserAction,
} from '../actions';
import { getScenarioDetailSections } from '../sections';
import { getScenarioDetailViewModel } from '../viewModel';
import { ScenarioDetailPanel } from './ScenarioDetailPanel';

type ScenarioDetailViewProps = {
  id: string;
};

/** 詳細ペインに渡す表示データと操作を組み立てる。 */
export const ScenarioDetailView = async ({ id }: ScenarioDetailViewProps) => {
  const viewModel = await getScenarioDetailViewModel(id);
  if (isNil(viewModel)) notFound();

  const sections = getScenarioDetailSections(viewModel.scenario);
  const onSetFavorite = setFavoriteForCurrentUserAction.bind(null, id);
  const onTogglePlayed = togglePlayedForCurrentUserAction.bind(null, id);

  return (
    <ScenarioDetailPanel
      {...viewModel}
      sections={sections}
      onSetFavorite={onSetFavorite}
      onTogglePlayed={onTogglePlayed}
    />
  );
};
