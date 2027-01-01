import { LOGIN_PROVIDER_NAMES } from '@/lib/loginProvider';

import type { LinkSection } from '@/lib/authFlow';
import type { LinkResult } from '@/store/linkResult';

/** その節の「連携」から始めた連携に失敗したか */
export const hasLinkFailed = (
  result: LinkResult | null,
  section: LinkSection,
): result is LinkResult =>
  result?.section === section && result.status !== 'linked';

/** 連携に失敗したときに、押したボタンのある節に出す文。その節に出すものが無ければ null */
export const getLinkFailureMessage = (
  result: LinkResult | null,
  section: LinkSection,
) => {
  if (!hasLinkFailed(result, section)) return null;
  const name = LOGIN_PROVIDER_NAMES[result.provider];
  const failure = `${name}を連携できませんでした。`;
  return result.status === 'conflict'
    ? `${failure}この${name}アカウントは、別の登録で使われています。`
    : failure;
};
