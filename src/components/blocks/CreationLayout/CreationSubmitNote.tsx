import * as styles from './styles';

const WARNING_PREFIX = '登録できません。';

type CreationSubmitNoteProps = {
  /** 登録ボタンの aria-describedby で参照する id */
  id: string;
  message: string;
  isInvalid: boolean;
};

/**
 * 登録ボタンの読み上げ用の説明と、送信を試したときの警告。
 * 画面には出さない（足りない項目は目次・状態の帯・欄のエラーで見せる）。
 * 警告は最初から置いてある空のライブ領域に入れる（後から差し込むと読み上げられないため）。
 */
export const CreationSubmitNote = ({
  id,
  message,
  isInvalid,
}: CreationSubmitNoteProps) => (
  <>
    <span id={id} className={styles.creationSubmitHidden}>
      {message}
    </span>
    <output className={styles.creationSubmitHidden}>
      {isInvalid ? `${WARNING_PREFIX}${message}` : null}
    </output>
  </>
);
