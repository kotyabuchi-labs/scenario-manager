import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';

type DeleteReviewDialogProps = {
  open: boolean;
  onClose: () => void;
  onDelete: () => void;
  /** 閉じ終わったとき */
  onExitComplete: () => void;
};

/** 自分のレビューを削除する前に確かめるダイアログ。 */
export const DeleteReviewDialog = ({
  open,
  onClose,
  onDelete,
  onExitComplete,
}: DeleteReviewDialogProps) => (
  <ConfirmDialog
    tone="negative"
    open={open}
    onOpenChange={(details) => {
      if (!details.open) onClose();
    }}
    title="レビューを削除しますか？"
    description="削除したレビューは元に戻せません。"
    confirmLabel="削除する"
    onConfirm={onDelete}
    onExitComplete={onExitComplete}
  />
);

export type { DeleteReviewDialogProps };
