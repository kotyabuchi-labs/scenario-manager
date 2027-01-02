'use client';

import { useId, useState } from 'react';
import { Plus } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { BotSetupSteps } from './BotSetupSteps';
import * as styles from './styles';

import { RadioGroup } from '@/components/elements/radio-group';

import type { ChannelGuilds } from '../../../interface';

type GuildChoicesProps = Omit<
  Extract<ChannelGuilds, { status: 'linked' }>,
  'status'
> & {
  selectedId: string | null;
  onSelect: (guildId: string) => void;
  /** 作成している途中で、選び直せないか */
  isLocked: boolean;
  isReloading: boolean;
  onReload: () => void;
};

/** チャンネルの作成先のサーバー。「チャンネルの管理」の権限が無いサーバーは、理由を添えて選べなくする */
export const GuildChoices = ({
  guilds,
  botInvite,
  selectedId,
  onSelect,
  isLocked,
  isReloading,
  onReload,
}: GuildChoicesProps) => {
  const stepsId = useId();
  const [isOtherOpen, setIsOtherOpen] = useState(false);
  const isExpanded = isOtherOpen && !isLocked;

  return (
    <>
      <RadioGroup
        aria-label="サーバー"
        variant="option"
        orientation="vertical"
        value={selectedId}
        onValueChange={({ value }) => {
          if (!isNil(value)) onSelect(value);
        }}
        items={guilds.map(({ guildId, guildName, canManage }) => ({
          value: guildId,
          label: guildName,
          initial: [...guildName][0] ?? '',
          disabled: !canManage || (isLocked && guildId !== selectedId),
          ...(canManage ? {} : { description: '「チャンネルの管理」権限なし' }),
        }))}
      />
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={isExpanded ? stepsId : undefined}
        disabled={isLocked}
        className={styles.guild_other}
        onClick={() => setIsOtherOpen((isOpen) => !isOpen)}
      >
        <Plus size={18} aria-hidden="true" />
        ほかのサーバー
      </button>
      {isExpanded && (
        <div id={stepsId}>
          <BotSetupSteps
            botInvite={botInvite}
            isOnlyChoice={false}
            isReloading={isReloading}
            onReload={() => onReload()}
          />
        </div>
      )}
    </>
  );
};
