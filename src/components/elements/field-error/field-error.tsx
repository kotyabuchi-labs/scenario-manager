import * as styles from './styles';

type Props = {
  /** 入力欄の aria-describedby から参照する id */
  id?: string | undefined;
  error:
    | {
        message?: string;
      }
    | undefined;
};

/**
 * フォームのフィールドエラー表示コンポーネント
 * React Hook Formのエラーオブジェクトを受け取り、エラーメッセージを表示する
 */
export const FieldError = ({ id, error }: Props) => {
  if (!error) {
    return null;
  }

  return (
    <div id={id} role="alert" className={styles.fieldError}>
      <span className={styles.fieldError_message}>{error.message}</span>
    </div>
  );
};

export type { Props as FieldErrorProps };
