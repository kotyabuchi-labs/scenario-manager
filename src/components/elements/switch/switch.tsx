'use client';

import { Switch as ArkSwitch } from '@ark-ui/react/switch';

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
   * チェック状態が変更された時のコールバック
   */
  onCheckedChange?: (details: { checked: boolean }) => void;

  /**
   * 無効状態
   */
  disabled?: boolean;

  /** 押せる位置（フォーカス）を保ったまま、切り替えだけを止める */
  readOnly?: boolean;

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
  children,
  name,
  className,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  role,
  inputId,
}: SwitchProps) => {
  return (
    <ArkSwitch.Root
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      readOnly={readOnly}
      name={name}
      {...(inputId ? { ids: { hiddenInput: inputId } } : {})}
      className={`${styles.switchRoot} ${className ?? ''}`}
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
        role={role}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
      />
    </ArkSwitch.Root>
  );
};
