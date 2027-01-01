'use client';

import { useId } from 'react';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Switch } from '@/components/elements/switch';

import type { ReactNode } from 'react';
import type { SwitchProps } from '@/components/elements/switch';

type LabeledSwitchProps = {
  label: string;
  /** 名前の前に置く飾り（画面のどこに効くかを示す色の見本など） */
  leadingVisual?: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: NonNullable<SwitchProps['onCheckedChange']>;
  disabled?: boolean;
  /** 保存の応答を待つ間など、フォーカスを保ったまま切り替えだけを止める */
  readOnly?: boolean;
};

/** 名前と補足を表示するオン・オフのスイッチ。 */
export const LabeledSwitch = ({
  label,
  leadingVisual,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  readOnly = false,
}: LabeledSwitchProps) => {
  const labelId = useId();
  const inputId = `${labelId}-input`;
  const descriptionId = isNil(description)
    ? undefined
    : `${labelId}-description`;

  return (
    <div className={styles.labeledSwitch_row}>
      {/* 名前と補足を押しても切り替わるよう、入力欄の label にする */}
      <label
        htmlFor={inputId}
        className={styles.labeledSwitch_text}
        data-disabled={disabled || undefined}
      >
        <span className={styles.labeledSwitch_heading}>
          {isNil(leadingVisual) ? null : (
            <span aria-hidden="true">{leadingVisual}</span>
          )}
          <span id={labelId} className={styles.labeledSwitch_label}>
            {label}
          </span>
        </span>
        {descriptionId ? (
          <span id={descriptionId} className={styles.labeledSwitch_description}>
            {description}
          </span>
        ) : null}
      </label>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        readOnly={readOnly}
        ariaLabelledBy={labelId}
        inputId={inputId}
        role="switch"
        {...(descriptionId ? { ariaDescribedBy: descriptionId } : {})}
      />
    </div>
  );
};

export type { LabeledSwitchProps };
