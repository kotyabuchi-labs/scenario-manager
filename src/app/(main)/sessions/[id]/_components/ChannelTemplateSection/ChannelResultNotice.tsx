import { isNil } from 'ramda';

import * as styles from './styles';

import {
  CHANNEL_PERMISSION_GUIDE,
  channelDeletionTarget,
} from '@/lib/channelDeletionTarget';

import type { SessionChannelTemplateView } from '../../../interface';

type ChannelResultNoticeProps = {
  template: SessionChannelTemplateView | undefined;
  /** 頼んだ結果を待つ間も含めて、削除中か */
  isDeleting: boolean;
  /** この画面を開いている間に、チャンネルを消し終えたか */
  isDeleted: boolean;
  /** この画面を開いている間に、チャンネルを作り終えたか */
  isCreated: boolean;
};

const describeResult = ({
  template,
  isDeleting,
  isDeleted,
  isCreated,
}: ChannelResultNoticeProps) => {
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
  if (template?.status === 'created' && template.isDeletionFailed) {
    return {
      state: 'failed',
      // 何が残ったかは札で見えるので、読み上げだけに足す
      subject: `${channelDeletionTarget(template.channelCount)}を削除できませんでした。`,
      message: CHANNEL_PERMISSION_GUIDE,
    } as const;
  }
  return isCreated
    ? ({ state: 'created', message: 'チャンネルを作成しました' } as const)
    : ({ state: 'none', message: '' } as const);
};

/** 削除と作成の結果。作成の失敗は CreationNotice が出す。あとから入れた文が読み上げられるように、伝えることが無い間も領域を置く */
export const ChannelResultNotice = (props: ChannelResultNoticeProps) => {
  const notice = describeResult(props);
  return (
    <output className={styles.resultNotice({ state: notice.state })}>
      {'subject' in notice && (
        <span className={styles.resultNotice_subject}>{notice.subject}</span>
      )}
      {notice.message}
    </output>
  );
};
