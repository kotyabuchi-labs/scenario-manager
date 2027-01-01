import { getLinkFailureMessage } from './linkFailureMessage';
import * as styles from './styles';

import type { LinkSection } from '@/lib/authFlow';
import type { LinkResult } from '@/store/linkResult';

type LinkFailureProps = {
  linkResult: LinkResult | null;
  section: LinkSection;
};

/** 連携に失敗したことを、押したボタンのある節に出す。 */
export const LinkFailure = ({ linkResult, section }: LinkFailureProps) => {
  const message = getLinkFailureMessage(linkResult, section);
  return message ? (
    <p role="alert" className={styles.settings_status({ tone: 'error' })}>
      {message}
    </p>
  ) : null;
};
