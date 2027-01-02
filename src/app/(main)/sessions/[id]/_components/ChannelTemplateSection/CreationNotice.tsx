import { WarningCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { visuallyHidden } from '../../styles';
import { BotPermissionNotice } from './BotPermissionNotice';
import * as styles from './styles';

import type { CreationFailure } from './useChannelCreation';

type CreationNoticeProps = {
  failure: CreationFailure | undefined;
};

/** 作成の失敗。あとから入れた文が読み上げられるように、伝えることが無い間も領域を置く */
export const CreationNotice = ({ failure }: CreationNoticeProps) => (
  <div role="alert" className={isNil(failure) ? visuallyHidden : undefined}>
    {!isNil(failure) &&
      (isNil(failure.rejection) ? (
        <p className={styles.permissionNotice({ tone: 'danger' })}>
          <span className={styles.permissionNotice_icon}>
            <WarningCircle size={16} aria-hidden="true" />
          </span>
          {failure.message}
        </p>
      ) : (
        <BotPermissionNotice
          tone="danger"
          title={failure.message}
          guildId={failure.rejection.guildId}
          botPermissions={failure.rejection.botPermissions}
          isChecking={false}
        />
      ))}
  </div>
);
