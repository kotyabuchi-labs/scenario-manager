import { isNil } from 'ramda';

import { getSessionDetail } from './adapter';

import { SessionVisibilities } from '@/db/enum';
import { getPageViewerId } from '@/lib/pageViewerId';
import { isValidUlid } from '@/lib/validateUlid';

import type { Metadata } from 'next';

/** セッションを開くページのメタデータ。URL を知っている人だけのセッションは、検索エンジンに載せない。 */
export const getSessionMetadata = async (
  id: string,
  title: string,
): Promise<Metadata> => {
  if (!isValidUlid(id)) return { title };
  const session = await getSessionDetail(id, !isNil(await getPageViewerId()));
  const isLinkOnly =
    session.success &&
    session.data.visibility === SessionVisibilities.LINK_ONLY.value;
  return isLinkOnly ? { title, robots: { index: false } } : { title };
};
