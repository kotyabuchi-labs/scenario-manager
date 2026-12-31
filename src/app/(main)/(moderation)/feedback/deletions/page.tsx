import { FeedbackDeletions } from './_components/FeedbackDeletions';
import { getFeedbackDeletionsViewModel } from './viewModel';

export const metadata = {
  title: '削除の記録',
};

export default async function FeedbackDeletionsPage() {
  const { deletions } = await getFeedbackDeletionsViewModel();

  return <FeedbackDeletions deletions={deletions} />;
}
