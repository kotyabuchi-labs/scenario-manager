import { ScenarioDetailView } from '../../[id]/_components/ScenarioDetailView';
import { scenarioDetailQuery } from '../../[id]/detailQuery';

import type { ScreenInput } from '@/types/screenInput';

export const Metadata = () => (
  <>
    <title>シナリオ詳細</title>
    <meta name="description" content="シナリオの詳細情報" />
  </>
);

export const queries = ({ params }: ScreenInput<'id'>) => [
  scenarioDetailQuery(params.id),
];

export default function ScenarioDetailPage({ params }: ScreenInput<'id'>) {
  return <ScenarioDetailView id={params.id} />;
}
