import { isNil } from 'ramda';

import { NotificationsContent } from './_components/NotificationsContent';
import { NotificationsLoginRequired } from './_components/NotificationsLoginRequired';
import { getNotificationsViewModel } from './viewModel';

export const metadata = {
  title: '通知',
  description: 'セッションとフィードバックの通知を確かめます',
};

export default async function NotificationsPage() {
  const viewModel = await getNotificationsViewModel();

  if (isNil(viewModel)) {
    return <NotificationsLoginRequired />;
  }

  return (
    <NotificationsContent
      notifications={viewModel.notifications}
      now={new Date()}
    />
  );
}
