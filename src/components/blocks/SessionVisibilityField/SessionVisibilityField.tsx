'use client';

import { isNil } from 'ramda';

import { FormField } from '@/components/elements/form-field';
import { RadioGroup } from '@/components/elements/radio-group';
import { SessionVisibilities } from '@/db/enum';

import type { Enums } from '@/db/types';

const LABEL = '公開範囲';

const OPTIONS = Object.values(SessionVisibilities);

type SessionVisibilityFieldProps = {
  value: Enums<'session_visibility'> | undefined;
  onChange: (value: Enums<'session_visibility'>) => void;
  /** 選択肢の並べ方。horizontal はスマホの幅では縦に並ぶ */
  orientation?: 'horizontal' | 'vertical';
  /** 選んだ範囲の見え方を書いた要素の id */
  describedBy?: string | undefined;
};

/** セッションの公開範囲を選ぶ入力欄。見え方の説明は、使う画面が送信ボタンの近くに出す。 */
export const SessionVisibilityField = ({
  value,
  onChange,
  orientation = 'vertical',
  describedBy,
}: SessionVisibilityFieldProps) => (
  <FormField label={LABEL}>
    <RadioGroup
      aria-label={LABEL}
      aria-describedby={describedBy}
      variant="card"
      orientation={orientation}
      items={OPTIONS}
      value={value ?? ''}
      onValueChange={({ value: nextValue }) => {
        const option = OPTIONS.find(({ value }) => value === nextValue);
        if (!isNil(option)) onChange(option.value);
      }}
    />
  </FormField>
);
