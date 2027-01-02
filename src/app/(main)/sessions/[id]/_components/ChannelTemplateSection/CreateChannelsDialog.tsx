'use client';

import { useState } from 'react';
import { WarningCircle } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { visuallyHidden } from '../../styles';
import { BotSetupSteps } from './BotSetupSteps';
import { GuildChoices } from './GuildChoices';
import * as styles from './styles';
import { useChannelGuilds } from './useChannelGuilds';
import { useFocusOnReplaced } from './useFocusOnReplaced';
import { useGuildSelection } from './useGuildSelection';

import { LinkButton } from '@/components/elements/link-button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RetryButton } from '@/components/elements/retry-button';
import { Skeleton } from '@/components/elements/skeleton';

import type { ChannelGuilds } from '../../../interface';

type CreateChannelsDialogProps = {
  sessionId: string;
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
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
  finalFocus,
}: CreateChannelsDialogProps) => {
  const [visit, setVisit] = useState(0);
  const { channelGuilds, errorMessage, updatedAt, isFetching, reload } =
    useChannelGuilds(sessionId, visit, open);
  const linked = channelGuilds?.status === 'linked' ? channelGuilds : undefined;
  const { selected, select, reset } = useGuildSelection(linked?.guilds ?? []);
  const view = viewOf(channelGuilds, errorMessage);
  const bodyRef = useFocusOnReplaced(view);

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
      alert={view === 'failed' || isFetching ? undefined : errorMessage}
      mobileSheet
      footer={
        view === 'empty' || view === 'failed' ? null : (
          <>
            <ModalDismissButton onClick={() => onOpenChange({ open: false })}>
              キャンセル
            </ModalDismissButton>
            {view === 'unlinked' && (
              <LinkButton href="/settings#discord" size="md">
                アプリ設定で連携
              </LinkButton>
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
              onSelect={(guildId) => select(guildId)}
              isReloading={isFetching}
              onReload={() => reload()}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};
