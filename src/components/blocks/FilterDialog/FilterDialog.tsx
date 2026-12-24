'use client';

import { Dialog } from '@ark-ui/react/dialog';
import { X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { ScrollArea } from '@/components/elements/scroll-area';
import { underlineLabel, underlineLabelOnDark } from '@/styles/interaction';

import type { ReactNode } from 'react';

type FilterDialogProps = {
  /** 適用中の条件での件数（変更がないときのボタン表記に使う）。取得できていないときは undefined */
  totalCount: number | undefined;
  /** 適用していない変更があるか */
  isDirty: boolean;
  /** 適用できなかった理由など、ボタンの上に出す案内 */
  feedback?: ReactNode;
  onReset: () => void;
  onApply: () => void;
  children: ReactNode;
};

/**
 * 縮めた一覧の上に重ねて開き、条件をまとめて決めてから適用する絞り込み。
 *
 * 右の詳細を操作できるように非モーダルで使う。Dialog.Root（modal={false}）は親が持ち、
 * 基準の位置は position: relative の親（BrowsePanel の compact）になる。
 */
export const FilterDialog = ({
  totalCount,
  isDirty,
  feedback,
  onReset,
  onApply,
  children,
}: FilterDialogProps) => (
  <Dialog.Positioner className={styles.positioner}>
    <Dialog.Content className={styles.content}>
      <div className={styles.header}>
        <Dialog.Title className={styles.title}>絞り込み</Dialog.Title>
        <Dialog.CloseTrigger asChild>
          <IconButton
            size="sm"
            variant="subtle"
            status="secondary"
            aria-label="絞り込みを閉じる"
          >
            <X size={16} aria-hidden="true" />
          </IconButton>
        </Dialog.CloseTrigger>
      </div>

      <ScrollArea
        className={styles.body}
        viewportClassName={styles.bodyViewport}
      >
        {children}
      </ScrollArea>

      <div className={styles.feedback}>{feedback}</div>
      <div className={styles.footer}>
        <Button
          type="button"
          size="md"
          variant="subtle"
          status="secondary"
          className="group"
          onClick={onReset}
        >
          <span className={underlineLabel}>リセット</span>
        </Button>
        <Button type="button" size="md" className="group" onClick={onApply}>
          <span className={underlineLabelOnDark}>
            {/* 件数が分からない間（変更がある・取得できていない）は、件数ではなく「適用」と表記する */}
            {isDirty || isNil(totalCount)
              ? 'この条件で表示'
              : `${totalCount}件を表示`}
          </span>
        </Button>
      </div>
    </Dialog.Content>
  </Dialog.Positioner>
);
