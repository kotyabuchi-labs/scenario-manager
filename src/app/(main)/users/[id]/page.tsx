import { notFound } from 'next/navigation';
import { isNil } from 'ramda';

import { UserDetailContent } from './_components/UserDetailContent';
import { getUserByPageId } from './adapter';
import { getUserViewModel } from './viewModel';

import type { Metadata } from 'next';
import type { UserProfilePageProps } from './interface';

export async function generateMetadata({
  params,
}: UserProfilePageProps): Promise<Metadata> {
  const { id } = await params;
  const result = await getUserByPageId(id);

  // 取得の失敗では、利用者がいないとは分からない。題名は付けず、サイト名のままにする
  if (!result.success) return {};
  if (isNil(result.data)) {
    return {
      title: 'ユーザーが見つかりません',
    };
  }

  return {
    title: `${result.data.nickname}のプロフィール`,
    description: result.data.bio ?? undefined,
  };
}

export default async function UserProfilePage({
  params,
}: UserProfilePageProps) {
  const { id } = await params;
  const result = await getUserViewModel(id);
  if (!result.success) throw result.error;
  if (isNil(result.data)) notFound();

  return <UserDetailContent viewModel={result.data} />;
}
