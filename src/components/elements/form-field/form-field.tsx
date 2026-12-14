import { isNil } from 'ramda';

import { FieldError } from '../field-error/field-error';
import * as styles from './styles';

import type { ReactNode } from 'react';

type FormFieldProps = {
  /** ラベルテキスト */
  label: string;
  /** 単一入力のラベルの横に置く補足や操作。 */
  labelAside?: ReactNode;
  /** 入力要素のID（指定時はlabel要素を使用、未指定時はfieldset/legendを使用） */
  id?: string;
  /** 必須マーク表示 */
  required?: boolean;
  /** 必須マークの文言 */
  requiredText?: string;
  /** グループの legend を読み上げ用に残して視覚的に隠す。 */
  hideLegend?: boolean;
  /** エラーオブジェクト（React Hook Form互換） */
  error?: { message?: string } | undefined;
  /** 入力欄から参照するエラーメッセージの ID */
  errorId?: string;
  /** フィールドグループの説明を参照する ID */
  'aria-describedby'?: string | undefined;
  /** ヒントテキスト */
  hint?: string;
  /** 入力欄から参照するヒントの ID */
  hintId?: string;
  /** 入力要素 */
  children: ReactNode;
};

/**
 * フォームフィールドの共通ラッパーコンポーネント
 *
 * - idあり: <div> + <label> で単一入力フィールドをラップ
 * - idなし: <fieldset> + <legend> で複数入力グループをラップ
 *
 * @example
 * // 単一入力（テキストフィールド等）
 * <FormField id="name" label="名前" required error={errors.name}>
 *   <Input id="name" {...register('name')} />
 * </FormField>
 *
 * @example
 * // グループ入力（ラジオボタン、チップ選択等）
 * <FormField label="システム" required error={errors.system}>
 *   <ChipGroup>...</ChipGroup>
 * </FormField>
 */
export const FormField = ({
  label,
  labelAside,
  id,
  required = false,
  requiredText = '*',
  hideLegend = false,
  error,
  errorId,
  'aria-describedby': groupDescription,
  hint,
  hintId,
  children,
}: FormFieldProps) => {
  const hintText = !isNil(hint) && (
    <p id={hintId} className={styles.formField_hint}>
      {hint}
    </p>
  );

  // idが指定されている場合はlabel要素を使用
  if (!isNil(id)) {
    const fieldLabel = (
      <label htmlFor={id} className={styles.formField_label}>
        {label}
        {required && (
          <span className={styles.formField_required}>{requiredText}</span>
        )}
      </label>
    );

    return (
      <div className={styles.formField_container}>
        {isNil(labelAside) ? (
          fieldLabel
        ) : (
          <div className={styles.formField_labelRow}>
            {fieldLabel}
            {labelAside}
          </div>
        )}
        {children}
        {hintText}
        <FieldError id={errorId} error={error} />
      </div>
    );
  }

  // idがない場合はfieldset/legendを使用（複数入力グループ用）
  return (
    <fieldset
      className={styles.formField_fieldset}
      aria-describedby={groupDescription}
    >
      <legend
        className={
          hideLegend ? styles.formField_hiddenLegend : styles.formField_label
        }
      >
        {label}
        {required && (
          <span className={styles.formField_required}>{requiredText}</span>
        )}
      </legend>
      {children}
      {hintText}
      <FieldError id={errorId} error={error} />
    </fieldset>
  );
};

export type { FormFieldProps };
