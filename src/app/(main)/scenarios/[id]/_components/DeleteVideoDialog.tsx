import { isNil } from 'ramda';

import { describeVideo } from '../videoUrl';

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
      isNil(video)
        ? null
        : `「${video.title}」がプレイ動画の一覧から消えます。${describeVideo(video.videoUrl).siteName} の動画は消えません。`
    }
    confirmLabel="削除する"
    onConfirm={onDelete}
    onExitComplete={onExitComplete}
  />
);

export type { DeleteVideoDialogProps };
