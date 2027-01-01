'use client';

import { useEffect, useRef } from 'react';
import { Switch as ArkSwitch } from '@ark-ui/react/switch';
import { isNil } from 'ramda';

import * as styles from './styles';

export type SwitchProps = {
  /**
   * チェック状態
   */
  checked?: boolean;

  /**
   * 初期チェック状態
   */
  defaultChecked?: boolean;

  /**
   * チェック状態が変更された時のコールバック。
   * checked を渡すときは、切り替えないなら親が何かを描き直すか、readOnly で押せなくする
   */
  onCheckedChange?: (details: { checked: boolean }) => void;

  /**
   * 無効状態
   */
  disabled?: boolean;

  /** 押せる位置（フォーカス）を保ったまま、切り替えだけを止める */
  readOnly?: boolean;

  /** 使えないことを薄い表示と支援技術で伝える。理由（ariaDescribedBy）まで読めるよう、フォーカスは受け取る */
  ariaDisabled?: boolean;

  /**
   * ラベルテキスト
   */
  children?: React.ReactNode;

  /**
   * フォーム送信時の名前
   */
  name?: string;

  /**
   * 追加のクラス名
   */
  className?: string;

  /**
   * アクセシビリティ用ラベル
   */
  ariaLabel?: string;

  /**
   * アクセシビリティ用ラベル参照
   */
  ariaLabelledBy?: string;

  /**
   * アクセシビリティ用の補足文参照
   */
  ariaDescribedBy?: string;

  /** オン・オフのスイッチとして読み上げる場合に指定する。 */
  role?: 'switch';

  /** 外に置いた `<label htmlFor>` から切り替えられるよう、入力欄に付ける id（画面の中で一意にする。`useId` から作る） */
  inputId?: string;
};

/**
 * スイッチコンポーネント
 *
 * オン/オフの切り替えを行う。
 *
 * @example
 * const [checked, setChecked] = useState(false);
 *
 * <Switch
 *   checked={checked}
 *   onCheckedChange={(details) => setChecked(details.checked)}
 * >
 *   通知を有効にする
 * </Switch>
 */
export const Switch = ({
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  readOnly,
  ariaDisabled = false,
  children,
  name,
  className,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  role,
  inputId,
}: SwitchProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // 押しても親が checked を変えず、先に確認を出すなどしたときは、Ark が入力欄を戻さず、
  // 読み上げと次に押したときの向きが見た目とずれる。親が描き直すたびに、親の値にそろえる
  useEffect(() => {
    if (!isNil(checked) && !isNil(inputRef.current)) {
      inputRef.current.checked = checked;
    }
  });

  return (
    <ArkSwitch.Root
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      readOnly={readOnly || ariaDisabled}
      name={name}
      {...(inputId ? { ids: { hiddenInput: inputId } } : {})}
      className={`${styles.switchRoot} ${ariaDisabled ? styles.switchUnavailable : ''} ${className ?? ''}`}
    >
      <ArkSwitch.Control className={styles.switchControl}>
        <ArkSwitch.Thumb className={styles.switchThumb} />
      </ArkSwitch.Control>
      {children && (
        <ArkSwitch.Label className={styles.switchLabel}>
          {children}
        </ArkSwitch.Label>
      )}
      <ArkSwitch.HiddenInput
        ref={inputRef}
        role={role}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-disabled={ariaDisabled || undefined}
      />
    </ArkSwitch.Root>
  );
};
