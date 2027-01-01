'use client';

import { useId, useOptimistic, useRef, useState, useTransition } from 'react';
import { LockSimple, Plus } from '@phosphor-icons/react/ssr';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';

import { deleteLinkAction, upsertLinkAction } from '../../actions';
import { parseLinkDraft } from '../../sessionFormDrafts';
import * as pageStyles from '../../styles';
import { getLinkLabels } from './getLinkLabels';
import { LinkFormDialog } from './LinkFormDialog';
import { LinkItem } from './LinkItem';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ConfirmDialog } from '@/components/blocks/ConfirmDialog';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';
import { underlineLabel } from '@/styles/interaction';

import type { SessionLink, UserRole } from '../../../interface';
import type { SessionLinkValues } from '../../schema';

type ToolsSectionProps = {
  links: SessionLink[];
  canViewLinks: boolean;
  userRole: UserRole;
  sessionId: string;
};

type OptimisticAction =
  | { type: 'add'; link: SessionLink }
  | { type: 'update'; link: SessionLink }
  | { type: 'delete'; linkId: string };

/** 楽観的更新の reducer */
const optimisticReducer = (
  state: SessionLink[],
  action: OptimisticAction,
): SessionLink[] => {
  switch (action.type) {
    case 'add':
      return [...state, action.link];
    case 'update':
      return state.map((link) =>
        link.linkId === action.link.linkId ? action.link : link,
      );
    case 'delete':
      return state.filter((link) => link.linkId !== action.linkId);
  }
};

export const ToolsSection = ({
  links,
  canViewLinks,
  userRole,
  sessionId,
}: ToolsSectionProps) => {
  const titleId = useId();
  const isManager = userRole === 'manager';
  const [isPending, startTransition] = useTransition();
  const [optimisticLinks, dispatchOptimistic] = useOptimistic(
    links,
    optimisticReducer,
  );

  /** 最後に送った追加。結果が分からないまま同じ内容を送り直すとき、同じ ID を使う */
  const lastAdded = useRef<{ id: string; data: SessionLinkValues } | null>(
    null,
  );

  // ダイアログ状態
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<SessionLink | undefined>(
    undefined,
  );
  /** ログインし直したあとに戻す入力 */
  const [draft, setDraft] = useState<SessionLinkValues>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingLink, setDeletingLink] = useState<SessionLink | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-link:${sessionId}`,
    parse: parseLinkDraft,
    onRestore: ({ linkId, ...values }) => {
      // 編集していたリンクが、その間に削除されていたら、追加として戻す
      const target = links.find((link) => link.linkId === linkId);
      setEditingLink(target);
      setDraft(isNil(target) ? values : { ...values, linkId });
      setDialogOpen(true);
    },
  });

  /** 追加ボタン押下 */
  const handleOpenAdd = () => {
    setEditingLink(undefined);
    setDraft(undefined);
    setServerError(null);
    setDialogOpen(true);
  };

  /** 編集ボタン押下 */
  const handleEdit = (link: SessionLink) => {
    setEditingLink(link);
    setDraft(undefined);
    setServerError(null);
    setDialogOpen(true);
  };

  /** ダイアログ開閉。保存中は閉じさせず、失敗の文を見えるところに残す */
  const handleOpenChange = (details: { open: boolean }) => {
    if (!details.open && isPending) return;
    setDialogOpen(details.open);
    if (!details.open) {
      setServerError(null);
    }
  };

  /** 新しいリンクを、画面で決めた ID で送る */
  const addLink = async (data: SessionLinkValues) => {
    const firstId = equals(lastAdded.current?.data, data)
      ? lastAdded.current?.id
      : undefined;
    const { id, result } = await sendNewRow(firstId ?? ulid(), (newLinkId) =>
      confirmRepeatableSave(() => upsertLinkAction(sessionId, data, newLinkId)),
    );
    lastAdded.current = result?.success ? null : { id, data };
    return result;
  };

  /** 追加・更新の実行 */
  const handleAddOrUpdate = (data: SessionLinkValues) => {
    setServerError(null);

    const isUpdate = Boolean(data.linkId);

    startTransition(async () => {
      // 楽観的更新用の仮リンク
      const optimisticLink: SessionLink = {
        linkId: data.linkId ?? `temp-${Date.now()}`,
        linkType: data.linkType,
        url: data.url,
        label: data.label ?? null,
        sessionId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (isUpdate) {
        dispatchOptimistic({ type: 'update', link: optimisticLink });
      } else {
        dispatchOptimistic({ type: 'add', link: optimisticLink });
      }

      const result = isUpdate
        ? await confirmRepeatableSave(() =>
            upsertLinkAction(sessionId, data, null),
          )
        : await addLink(data);
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('リンクを保存できた'));
        return;
      }

      if (result.success) markSessionListsDirty();
      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin('リンクを保存できませんでした', data);
      } else if (!result.success) {
        setServerError(result.error.message);
      } else {
        removeDraft();
        setDialogOpen(false);
      }
    });
  };

  /** ゴミ箱の押下。対象を覚えて削除の確認を開く */
  const handleRequestDelete = (link: SessionLink) => {
    setDeletingLink(link);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  /** 確認が閉じ終わってから対象と失敗の文を消す（閉じる途中で見出しが変わらないように） */
  const handleDeleteExitComplete = () => {
    setDeletingLink(null);
    setDeleteError(null);
  };

  /** 確認されたリンクを削除する。 */
  const handleConfirmDelete = () => {
    if (isPending || isNil(deletingLink)) return;
    const { linkId } = deletingLink;
    setDeleteError(null);

    startTransition(async () => {
      dispatchOptimistic({ type: 'delete', linkId });

      const result = await confirmRepeatableSave(() =>
        deleteLinkAction(linkId, sessionId),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setDeleteError(unconfirmedMessage('リンクを削除できた'));
        return;
      }

      if (!result.success) {
        setDeleteError(result.error.message);
        return;
      }

      markSessionListsDirty();
      setDeleteDialogOpen(false);
    });
  };

  return (
    <section className={pageStyles.detailSection} aria-labelledby={titleId}>
      <div className={pageStyles.sectionHeadingRow}>
        <h2 id={titleId} className={pageStyles.sectionTitle}>
          会場・ツール
        </h2>
        {isManager && (
          <Button
            type="button"
            size="xs"
            variant="subtle"
            status="secondary"
            className={pageStyles.sectionAction}
            onClick={handleOpenAdd}
            disabled={isPending}
            prefix={<Plus size={16} aria-hidden="true" />}
          >
            <span className={underlineLabel}>リンクを追加</span>
          </Button>
        )}
      </div>

      <div className={pageStyles.tools_list}>
        {!canViewLinks ? (
          <Badge
            size="xs"
            variant="muted"
            icon={<LockSimple size={12} aria-hidden="true" />}
            className={pageStyles.tools_lockedBadge}
          >
            参加者だけに表示
          </Badge>
        ) : optimisticLinks.length === 0 ? (
          <p className={pageStyles.emptyText}>リンクはまだ追加されていません</p>
        ) : (
          optimisticLinks.map((link) => (
            <LinkItem
              key={link.linkId}
              link={link}
              isManager={isManager}
              onEdit={handleEdit}
              onRequestDelete={handleRequestDelete}
              isPending={isPending}
            />
          ))
        )}
      </div>

      {/* リンク追加・編集ダイアログ */}
      <LinkFormDialog
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        editingLink={editingLink}
        draft={draft}
        onSubmit={handleAddOrUpdate}
        isPending={isPending}
        serverError={serverError}
      />
      <ConfirmDialog
        tone="negative"
        open={deleteDialogOpen}
        onOpenChange={({ open }) => setDeleteDialogOpen(open)}
        onExitComplete={handleDeleteExitComplete}
        title={
          isNil(deletingLink)
            ? 'リンクを削除しますか？'
            : `「${getLinkLabels(deletingLink).displayLabel}」を削除しますか？`
        }
        confirmLabel="削除する"
        onConfirm={handleConfirmDelete}
        pending={isPending}
        error={deleteError}
      />
    </section>
  );
};

export type { ToolsSectionProps };
