import { ScenarioDetailView } from '../../[id]/_components/ScenarioDetailView';

export const metadata = {
  title: 'シナリオ詳細',
  description: 'シナリオの詳細情報',
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ScenarioDetailPage({ params }: PageProps) {
  const { id } = await params;
  return <ScenarioDetailView id={id} />;
}
