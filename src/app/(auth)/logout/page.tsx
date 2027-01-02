import { redirect } from 'next/navigation';

import { logout } from './actions';

export default async function LogoutPage() {
  const result = await logout();
  if (result.success) redirect('/');
  throw new Error(result.error.message);
}
