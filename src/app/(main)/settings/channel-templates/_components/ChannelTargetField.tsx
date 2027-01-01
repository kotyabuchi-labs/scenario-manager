import { useId } from 'react';
import { isNil } from 'ramda';

import { PLAYER_SLOTS } from './channelLabels';
import * as styles from './styles';

import { FormField } from '@/components/elements/form-field';
import { RadioGroup } from '@/components/elements/radio-group';
import { ToggleGroup } from '@/components/elements/toggle-group';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

const TARGET_ITEMS = [
  { value: 'all', label: 'PL全員' },
  { value: 'slots', label: '特定のPC' },
];

const SLOT_ITEMS = PLAYER_SLOTS.map((slot) => ({
  slot,
  value: `${slot}`,
  item: `PC${slot}`,
  label: `PC${slot}`,
}));

type ChannelTargetFieldProps = {
  target: TemplateChannel['target'];
  slots: TemplateChannel['slots'];
  error: string | undefined;
  /** 指で押しやすい高さにするか */
  isSheet: boolean;
  onChange: (patch: Partial<Pick<TemplateChannel, 'target' | 'slots'>>) => void;
};

/** PL の権限の対象を、全員か PC の番号で選ぶ。 */
export const ChannelTargetField = ({
  target,
  slots,
  error,
  isSheet,
  onChange,
}: ChannelTargetFieldProps) => {
  const errorId = `${useId()}-error`;

  const changeSlots = (values: string[]) =>
    onChange({
      slots: SLOT_ITEMS.filter(({ value }) => values.includes(value)).map(
        ({ slot }) => slot,
      ),
    });

  return (
    <div className={styles.target}>
      <RadioGroup
        variant="option"
        aria-label="対象のPL"
        items={TARGET_ITEMS}
        value={target}
        onValueChange={({ value }) =>
          onChange({ target: value === 'slots' ? 'slots' : 'all' })
        }
      />
      {target === 'slots' ? (
        <FormField
          label="対象のPC"
          hideLegend
          error={isNil(error) ? undefined : { message: error }}
          errorId={errorId}
          aria-describedby={isNil(error) ? undefined : errorId}
        >
          <ToggleGroup
            multiple
            variant="option"
            size={isSheet ? 'md' : 'sm'}
            items={SLOT_ITEMS}
            value={slots.map((slot) => `${slot}`)}
            onValueChange={({ value }) => changeSlots(value)}
          />
        </FormField>
      ) : null}
    </div>
  );
};

export type { ChannelTargetFieldProps };
