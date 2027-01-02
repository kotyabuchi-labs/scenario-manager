'use client';

import { useEffect, useRef, useState } from 'react';
import { WarningCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { visuallyHidden } from '../../styles';
import { BotPermissionNotice } from './BotPermissionNotice';
import { BotSetupSteps } from './BotSetupSteps';
import { GuildChoices } from './GuildChoices';
import { MissingMembers } from './MissingMembers';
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
import type {
  CreationFailure,
  Destination,
  MissingAt,
  WaitingFor,
} from './useChannelCreation';

type CreateChannelsDialogProps = {
  sessionId: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** 閉じ切って、背景がまた読み上げの対象に戻った */
  onClosed: () => void;
  /** サーバーを選び直した */
  onSelectionChange: () => void;
  /** 入れない人がいないかを確かめて、選んだサーバーにチャンネルを作る */
  onCreate: (guild: Destination) => void;
  /** 作る前に知らせる、まだ入れない人 */
  missing: MissingAt | undefined;
  /** 作らずに、作成先の選択に戻る */
  onBack: () => void;
  /** 入れない人がいるまま作る */
  onProceed: (guildId: string) => void;
  /** 「作成」を押したあと、いま待っていること */
  waitingFor: WaitingFor | undefined;
  failure: CreationFailure | undefined;
  finalFocus: () => HTMLElement | null;
};

const CHECKING_TEXT = 'Botの権限を確認中';
const WAITING_TEXT: Record<WaitingFor, string> = {
  members: '参加者を確認中',
  creation: '作成中',
};

/** ダイアログの中に、いま出すもの */
const viewOf = (
  channelGuilds: ChannelGuilds | undefined,
  errorMessage: string | undefined,
  missing: MissingAt | undefined,
) => {
  if (!isNil(missing)) return 'missing';
  if (isNil(channelGuilds)) return isNil(errorMessage) ? 'loading' : 'failed';
  if (channelGuilds.status === 'unlinked') return 'unlinked';
  return channelGuilds.guilds.length === 0 ? 'empty' : 'guilds';
};

/** チャンネルを作る前に、作成先のサーバーを選ぶダイアログ */
export const CreateChannelsDialog = ({
  sessionId,
  open,
  onOpenChange,
  onClosed,
  onSelectionChange,
  onCreate,
  missing,
  onBack,
  onProceed,
  waitingFor,
  failure,
  finalFocus,
}: CreateChannelsDialogProps) => {
  const [visit, setVisit] = useState(0);
  const { channelGuilds, errorMessage, updatedAt, isFetching, reload } =
    useChannelGuilds(sessionId, visit, open);
  const linked = channelGuilds?.status === 'linked' ? channelGuilds : undefined;
  const { selected, select, reset } = useGuildSelection(linked?.guilds ?? []);
  const { shortage, isRejected, isComplete, isRechecked, isChecking } =
    useBotPermissions(
      sessionId,
      visit,
      open ? selected?.guildId : undefined,
      failure?.rejection,
    );
  const isBlocked = isNil(selected) || (!isNil(shortage) && !isRejected);
  const permissionTitle = isRechecked
    ? 'Botの権限がまだ足りません'
    : 'Botの権限が足りません';
  const view = viewOf(channelGuilds, errorMessage, missing);
  const waitingText = isNil(waitingFor) ? undefined : WAITING_TEXT[waitingFor];
  const title = isNil(missing)
    ? 'チャンネルの作成先'
    : `まだ入れない人が${missing.notInGuild.length + missing.notLinked.length}人います`;
  const bodyRef = useFocusOnReplaced(
    view === 'guilds' && !isNil(shortage) ? 'shortage' : view,
  );
  // サーバーが多いと、断られた知らせが一覧の下に隠れる
  const noticeRef = useRef<HTMLDivElement>(null);
  const rejectedAt = failure?.rejection?.rejectedAt;
  useEffect(() => {
    if (!isNil(rejectedAt)) {
      noticeRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [rejectedAt]);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={() => {
        setVisit((count) => count + 1);
        reset();
        onClosed();
      }}
      finalFocus={finalFocus}
      title={title}
      alert={
        view === 'failed' || view === 'missing'
          ? undefined
          : ((isNil(failure?.rejection) ? failure?.message : undefined) ??
            (isFetching ? undefined : errorMessage))
      }
      mobileSheet
      footer={
        view === 'empty' || view === 'failed' ? null : !isNil(missing) ? (
          // 続けて押して確認を飛ばさないように、「作成」とは別のボタンにする
          <>
            <ModalDismissButton key="back" onClick={() => onBack()}>
              戻る
            </ModalDismissButton>
            <Button
              key="proceed"
              type="button"
              size="md"
              onClick={() => onProceed(missing.guild.guildId)}
            >
              このまま作成
            </Button>
          </>
        ) : (
          <>
            <ModalDismissButton onClick={() => onOpenChange({ open: false })}>
              {waitingFor === 'creation' ? '閉じる' : 'キャンセル'}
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
                loading={!isNil(waitingText) || isChecking}
                loadingText={waitingText ?? CHECKING_TEXT}
                // disabled にするとフォーカスが外れるので、aria-disabled で伝える
                aria-disabled={isBlocked || undefined}
                onClick={() => {
                  if (!isNil(selected) && !isBlocked) onCreate(selected);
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
        {/* biome-ignore lint/a11y/useSemanticElements: 中に段落と一覧を置くので output は使えない */}
        <div role="status">
          {!isNil(missing) && (
            <>
              <span className={visuallyHidden}>{title}</span>
              <MissingMembers
                guildName={missing.guild.guildName}
                notInGuild={missing.notInGuild}
                notLinked={missing.notLinked}
              />
            </>
          )}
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
              isLocked={!isNil(waitingFor)}
              isReloading={isFetching}
              onReload={() => reload()}
            />
          </div>
        )}
        {/* biome-ignore lint/a11y/useSemanticElements: 中に一覧とリンクを置くので output は使えない */}
        <div role="status">
          {view === 'guilds' && (!isNil(waitingText) || isChecking) && (
            <span className={visuallyHidden}>
              {waitingText ?? CHECKING_TEXT}
            </span>
          )}
          {view === 'guilds' && isRechecked && isComplete && !isChecking && (
            <span className={visuallyHidden}>Botの権限がそろいました</span>
          )}
          {view === 'guilds' && !isNil(selected) && !isNil(shortage) && (
            <div ref={noticeRef} className={styles.createDialog_notice}>
              <BotPermissionNotice
                tone={isRejected ? 'danger' : 'neutral'}
                title={
                  (isRejected ? failure?.message : undefined) ?? permissionTitle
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
