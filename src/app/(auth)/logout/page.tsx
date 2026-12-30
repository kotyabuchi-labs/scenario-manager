import { logout } from './actions';

export default async function LogoutPage() {
  await logout();
  throw new Error('ログアウトできませんでした');
}
