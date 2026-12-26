import { notFound } from 'next/navigation';

import { ScenarioForm } from '../../new/_components';
import { EDIT_FORM_TEXTS } from '../../new/_components/scenarioFormTexts';
import { ScenarioEditDenied } from './_components/ScenarioEditDenied';
import { getScenarioEditViewModel } from './viewModel';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { ViewerUnavailablePage } from '@/components/blocks/ViewerUnavailable';
import { getCurrentViewer } from '@/lib/currentUser';

export const metadata = {
  title: EDIT_FORM_TEXTS.title,
  description: '登録したシナリオの内容を直します',
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function ScenarioEditPage({ params }: PageProps) {
  const { id } = await params;
  const viewer = await getCurrentViewer();
  if (!viewer.success && viewer.error.reason === 'unavailable') {
    return <ViewerUnavailablePage title={metadata.title} />;
  }
  if (!viewer.success && viewer.error.reason === 'unauthenticated') {
    return (
      <LoginRequired
        title={metadata.title}
        message="シナリオを編集するにはログインが必要です"
      />
    );
  }

  const viewModel = await getScenarioEditViewModel(
    id,
    // 利用登録の途中の人は、編集できない利用者として扱う
    viewer.success ? viewer.data : null,
  );
  if (viewModel.status === 'not-found') notFound();
  if (viewModel.status === 'denied')
    return <ScenarioEditDenied scenarioId={id} />;

  return (
    <ScenarioForm
      scenarioId={id}
      systems={viewModel.systems}
      tags={viewModel.tags}
      defaultValues={viewModel.defaultValues}
    />
  );
}
