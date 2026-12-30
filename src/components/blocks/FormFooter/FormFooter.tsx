import * as styles from './styles';

import { Button } from '@/components/elements/button/button';

import type { ReactNode } from 'react';

type FormFooterProps = {
  /** 保存のボタンで送信するフォームの id。フッターはフォームの外に置かれる。 */
  formId: string;
  /** 知らせる状態。変更も結果も無い間は null */
  status: {
    tone: 'neutral' | 'error' | 'dirty' | 'success';
    message: string;
  } | null;
  saveLabel?: '更新する' | '保存する';
  isSaveBlocked: boolean;
  isResetBlocked: boolean;
  onReset: () => void;
  /** 状態を知らせたあとに取れる操作（最新の内容の読み込みなど）。 */
  statusAction?: ReactNode;
};

/** 設定のフォームの状態を通知し、保存と変更の取り消しを行う。 */
export const FormFooter = ({
  formId,
  status,
  saveLabel = '更新する',
  isSaveBlocked,
  isResetBlocked,
  onReset,
  statusAction,
}: FormFooterProps) => (
  <div className={styles.formFooter}>
    {/* 状態が出たときに読み上げられるよう、何も無い間も置いておく */}
    <output className={styles.formFooter_status({ tone: status?.tone })}>
      {status?.message}
    </output>
    {statusAction}
    <div className={styles.formFooter_actions}>
      <Button
        type="button"
        variant="subtle"
        status="secondary"
        size="md"
        className={styles.formFooter_button}
        aria-disabled={isResetBlocked}
        onClick={() => {
          if (!isResetBlocked) onReset();
        }}
      >
        変更を取り消す
      </Button>
      <Button
        type="submit"
        form={formId}
        size="md"
        className={styles.formFooter_button}
        aria-disabled={isSaveBlocked}
      >
        {saveLabel}
      </Button>
    </div>
  </div>
);

export type { FormFooterProps };
