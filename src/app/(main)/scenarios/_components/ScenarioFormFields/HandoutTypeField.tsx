'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import { FormField } from '@/components/elements/form-field';
import { RadioGroup } from '@/components/elements/radio-group';
import { HandoutTypes } from '@/db/enum';

import type { ComponentProps } from 'react';

const LABEL = 'ハンドアウト形式';

const OPTIONS = [
  { ...HandoutTypes.NONE, description: 'ハンドアウトを使わない' },
  { ...HandoutTypes.PUBLIC, description: '全員が同じ内容を読む' },
  { ...HandoutTypes.SECRET, description: 'PLごとに秘密がある' },
] as const;

type HandoutType = (typeof OPTIONS)[number]['value'];

type HandoutTypeFieldProps = {
  value?: HandoutType | null | undefined;
  onChange: (value: HandoutType) => void;
  error?: ComponentProps<typeof FormField>['error'];
};

/** ハンドアウト形式を選択する必須の入力欄。 */
export const HandoutTypeField = ({
  value,
  onChange,
  error,
}: HandoutTypeFieldProps) => {
  const errorId = useId();

  return (
    <FormField
      label={LABEL}
      required
      requiredText="必須"
      error={error}
      errorId={errorId}
    >
      <RadioGroup
        aria-label={LABEL}
        aria-invalid={Boolean(error?.message)}
        aria-describedby={error?.message ? errorId : undefined}
        variant="card"
        orientation="horizontal"
        required
        items={OPTIONS}
        value={value ?? ''}
        onValueChange={({ value: nextValue }) => {
          const option = OPTIONS.find(({ value }) => value === nextValue);
          if (!isNil(option)) onChange(option.value);
        }}
      />
    </FormField>
  );
};
