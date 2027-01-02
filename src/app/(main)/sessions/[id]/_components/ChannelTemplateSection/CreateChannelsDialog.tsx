'use client';

import { useState } from 'react';
import { WarningCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { visuallyHidden } from '../../styles';
import { BotPermissionNotice } from './BotPermissionNotice';
import { BotSetupSteps } from './BotSetupSteps';
import { GuildChoices } from './GuildChoices';
import * as styles from './styles';
import { useBotPermissions } from './useBotPermissions';
import { useChannelGuilds } from './useChannelGuilds';
import { useFocusOnReplaced } from './useFocusOnReplaced';
import { useGuildSelection } from './useGuildSelection';

import { Button } from '@/components/elements/button/button';
import { LinkButton } from '@/components/elements/link-button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RetryButton } from '@/components/elements/retry-button';
import { Skeleton } from '@/components/elements/skeleton';

import type { ChannelGuilds } from '../../../interface';

type CreateChannelsDialogProps = {
  sessionId: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** サーバーを選び直した */
  onSelectionChange: () => void;
  /** 選んだサーバーにチャンネルを作る */
  onCreate: (guildId: string) => void;
  /** 作り終わるのを待っている途中か */
  isCreating: boolean;
  /** 作れなかったときの文 */
  creationError: string | undefined;
  finalFocus: () => HTMLElement | null;
};

/** ダイアログの中に、いま出すもの */
const viewOf = (
  channelGuilds: ChannelGuilds | undefined,
  errorMessage: string | undefined,
) => {
  if (isNil(channelGuilds)) return isNil(errorMessage) ? 'loading' : 'failed';
  if (channelGuilds.status === 'unlinked') return 'unlinked';
  return channelGuilds.guilds.length === 0 ? 'empty' : 'guilds';
};

/** チャンネルを作る前に、作成先のサーバーを選ぶダイアログ */
export const CreateChannelsDialog = ({
  sessionId,
  open,
  onOpenChange,
  onSelectionChange,
  onCreate,
  isCreating,
  creationError,
  finalFocus,
}: CreateChannelsDialogProps) => {
  const [visit, setVisit] = useState(0);
  const { channelGuilds, errorMessage, updatedAt, isFetching, reload } =
    useChannelGuilds(sessionId, visit, open);
  const linked = channelGuilds?.status === 'linked' ? channelGuilds : undefined;
  const { selected, select, reset } = useGuildSelection(linked?.guilds ?? []);
  const { shortage, isComplete, isRechecked, isChecking } = useBotPermissions(
    sessionId,
    visit,
    open ? selected?.guildId : undefined,
  );
  const isBlocked = isNil(selected) || !isNil(shortage);
  const view = viewOf(channelGuilds, errorMessage);
  const bodyRef = useFocusOnReplaced(isNil(shortage) ? view : 'shortage');

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => {
        setVisit((count) => count + 1);
        reset();
      }}
      finalFocus={finalFocus}
      title="チャンネルの作成先"
      alert={
        view === 'failed'
          ? undefined
          : (creationError ?? (isFetching ? undefined : errorMessage))
      }
      mobileSheet
      footer={
        view === 'empty' || view === 'failed' ? null : (
          <>
            <ModalDismissButton onClick={() => onOpenChange({ open: false })}>
              {isCreating ? '閉じる' : 'キャンセル'}
            </ModalDismissButton>
            {view === 'unlinked' && (
              <LinkButton href="/settings#discord" size="md">
                アプリ設定で連携
              </LinkButton>
            )}
            {(view === 'loading' || view === 'guilds') && (
              <Button
                type="button"
                size="md"
                loading={isCreating || isChecking}
                loadingText={isCreating ? '作成中' : 'Botの権限を確認中'}
                // disabled にするとフォーカスが外れるので、aria-disabled で伝える
                aria-disabled={isBlocked || undefined}
                onClick={() => {
                  if (!isNil(selected) && !isBlocked)
                    onCreate(selected.guildId);
                }}
              >
                作成
              </Button>
            )}
          </>
        )
      }
    >
      <div ref={bodyRef} tabIndex={-1} className={styles.createDialog_body}>
        {/* biome-ignore lint/a11y/useSemanticElements: 中に段落を置くので output は使えない */}
        <div role="status">
          {view === 'loading' && (
            <span className={visuallyHidden}>サーバーを読み込んでいます</span>
          )}
          {view === 'unlinked' && (
            <p className={styles.createDialog_lead}>
              Discordを連携していません
            </p>
          )}
          {view === 'empty' && (
            <p key={updatedAt} className={styles.createDialog_lead}>
              作成できるサーバーがありません
            </p>
          )}
          {view === 'guilds' && (
            <span className={visuallyHidden}>
              {`サーバー${linked?.guilds.length}件`}
            </span>
          )}
        </div>
        {view === 'loading' && (
          <div className={styles.createDialog_list}>
            <Skeleton variant="rectangle" height={56} withA11y={false} />
            <Skeleton variant="rectangle" height={56} withA11y={false} />
          </div>
        )}
        {view === 'failed' && (
          <div className={styles.createDialog_error}>
            <WarningCircle
              size={28}
              aria-hidden="true"
              className={styles.createDialog_errorIcon}
            />
            <p key={updatedAt} role="alert">
              {errorMessage}
            </p>
            <RetryButton
              variant="subtle"
              status="secondary"
              loading={isFetching}
              onClick={() => reload()}
            />
          </div>
        )}
        {view === 'empty' && !isNil(linked) && (
          <BotSetupSteps
            botInvite={linked.botInvite}
            isOnlyChoice
            isReloading={isFetching}
            onReload={() => reload()}
          />
        )}
        {view === 'guilds' && !isNil(linked) && (
          <div className={styles.createDialog_list}>
            <GuildChoices
              guilds={linked.guilds}
              botInvite={linked.botInvite}
              selectedId={selected?.guildId ?? null}
              onSelect={(guildId) => {
                onSelectionChange();
                select(guildId);
              }}
              isLocked={isCreating}
              isReloading={isFetching}
              onReload={() => reload()}
            />
          </div>
        )}
        {/* biome-ignore lint/a11y/useSemanticElements: 中に一覧とリンクを置くので output は使えない */}
        <div role="status">
          {view === 'guilds' && isChecking && (
            <span className={visuallyHidden}>Botの権限を確認中</span>
          )}
          {view === 'guilds' && isRechecked && isComplete && !isChecking && (
            <span className={visuallyHidden}>Botの権限がそろいました</span>
          )}
          {view === 'guilds' && !isNil(selected) && !isNil(shortage) && (
            <div className={styles.createDialog_notice}>
              <BotPermissionNotice
                title={
                  isRechecked
                    ? 'Botの権限がまだ足りません'
                    : 'Botの権限が足りません'
                }
                guildId={selected.guildId}
                botPermissions={shortage}
                isChecking={isChecking}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
