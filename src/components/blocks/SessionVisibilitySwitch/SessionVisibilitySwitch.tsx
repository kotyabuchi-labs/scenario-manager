'use client';

import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { SessionVisibilities } from '@/db/enum';

import type { Enums } from '@/db/types';

export const FOLLOWERS_ONLY_LABEL = 'フォロワー限定公開';

type SessionVisibilitySwitchProps = {
  value: Enums<'session_visibility'> | undefined;
  onChange: (value: Enums<'session_visibility'>) => void;
  disabled?: boolean;
  description?: string;
  appearance?: 'default' | 'setting';
};

/** セッションの公開範囲を全体公開とフォロワー限定公開で切り替える。 */
export const SessionVisibilitySwitch = ({
  value,
  onChange,
  disabled = false,
  description = 'フォロワー限定に切り替えると非フォロワーには表示されません',
  appearance = 'default',
}: SessionVisibilitySwitchProps) => {
  return (
    <LabeledSwitch
      label={FOLLOWERS_ONLY_LABEL}
      description={description}
      checked={value === SessionVisibilities.FOLLOWERS_ONLY.value}
      onCheckedChange={({ checked }) =>
        onChange(
          checked
            ? SessionVisibilities.FOLLOWERS_ONLY.value
            : SessionVisibilities.PUBLIC.value,
        )
      }
      disabled={disabled}
      appearance={appearance}
    />
  );
};
