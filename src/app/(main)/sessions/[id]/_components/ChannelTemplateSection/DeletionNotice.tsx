import { isNil } from 'ramda';

import * as styles from './styles';

import {
  CHANNEL_PERMISSION_GUIDE,
  channelDeletionTarget,
} from '@/lib/channelDeletionTarget';

import type { SessionChannelTemplateView } from '../../../interface';

type DeletionNoticeProps = {
  template: SessionChannelTemplateView | undefined;
  /** 頼んだ結果を待つ間も含めて、削除中か */
  isDeleting: boolean;
  /** この画面を開いている間に、チャンネルを消し終えたか */
  isDeleted: boolean;
};

const describeDeletion = ({
  template,
  isDeleting,
  isDeleted,
}: DeletionNoticeProps) => {
  if (isDeleted) {
    return {
      state: 'deleted',
      message: isNil(template)
        ? 'チャンネルを削除しました。'
        : 'チャンネルを削除しました。Discord で /channels を実行すると作り直せます。',
    } as const;
  }
  if (isDeleting) {
    return {
      state: 'deleting',
      message: 'チャンネルを削除しています',
    } as const;
  }
  if (template?.status !== 'created' || !template.isDeletionFailed) {
    return { state: 'none', message: '' } as const;
  }
  return {
    state: 'failed',
    // 何が残ったかは札で見えるので、読み上げだけに足す
    subject: `${channelDeletionTarget(template.channelCount)}を削除できませんでした。`,
    message: CHANNEL_PERMISSION_GUIDE,
  } as const;
};

/** 削除の結果。あとから入れた文が読み上げられるように、伝えることが無い間も領域を置く */
export const DeletionNotice = (props: DeletionNoticeProps) => {
  const notice = describeDeletion(props);
  return (
    <output className={styles.deletionNotice({ state: notice.state })}>
      {'subject' in notice && (
        <span className={styles.deletionNotice_subject}>{notice.subject}</span>
      )}
      {notice.message}
    </output>
  );
};
