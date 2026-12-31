import { isNil } from 'ramda';

import { describeVideo } from '../videoUrl';
import * as styles from './styles';

import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';

import type { VideoLinkWithSession } from '../interface';

type DeleteVideoDialogProps = {
  open: boolean;
  /** 削除する動画。まだ1度も選んでいなければ null */
  video: VideoLinkWithSession | null;
  onClose: () => void;
  onDelete: () => void;
  /** 閉じ終わったとき */
  onExitComplete: () => void;
};

/** 自分が登録したプレイ動画を削除する前に確かめるダイアログ。 */
export const DeleteVideoDialog = ({
  open,
  video,
  onClose,
  onDelete,
  onExitComplete,
}: DeleteVideoDialogProps) => (
  <ConfirmDialog
    tone="negative"
    open={open}
    onOpenChange={(details) => {
      if (!details.open) onClose();
    }}
    title="プレイ動画を削除しますか？"
    description={
      isNil(video) ? null : (
        <>
          <strong className={styles.deleteVideo_title}>{video.title}</strong>
          <span>
            {describeVideo(video.videoUrl).siteName} の動画は残ります。
          </span>
        </>
      )
    }
    confirmLabel="一覧から削除"
    onConfirm={onDelete}
    onExitComplete={onExitComplete}
  />
);

export type { DeleteVideoDialogProps };
