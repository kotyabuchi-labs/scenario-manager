'use client';

import { isNil } from 'ramda';

import { FormField } from '@/components/elements/form-field';
import { RadioGroup } from '@/components/elements/radio-group';
import { SessionVisibilities } from '@/db/enum';

import type { Enums } from '@/db/types';

const LABEL = '公開範囲';

/** 募集が誰にどう見えるか */
const DESCRIPTIONS: Record<Enums<'session_visibility'>, string> = {
  PUBLIC: '募集一覧に表示されます',
  FOLLOWERS_ONLY: 'GMのフォロワーにだけ表示されます',
  LINK_ONLY: '募集一覧には表示されません',
};

const OPTIONS = Object.values(SessionVisibilities).map((option) => ({
  ...option,
  description: DESCRIPTIONS[option.value],
}));

type SessionVisibilityFieldProps = {
  value: Enums<'session_visibility'> | undefined;
  onChange: (value: Enums<'session_visibility'>) => void;
  /** 選択肢の並べ方。horizontal はスマホの幅では縦に並ぶ */
  orientation?: 'horizontal' | 'vertical';
};

/** セッションの公開範囲を選ぶ入力欄。見え方は、選択肢ごとに書く。 */
export const SessionVisibilityField = ({
  value,
  onChange,
  orientation = 'vertical',
}: SessionVisibilityFieldProps) => (
  <FormField label={LABEL}>
    <RadioGroup
      aria-label={LABEL}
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
