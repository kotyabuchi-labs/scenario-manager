'use client';

import { Dialog } from '@ark-ui/react/dialog';
import { X } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { FilterPanel } from '@/components/blocks/FilterPanel';
import { Button } from '@/components/elements/button/button';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { ScrollArea } from '@/components/elements/scroll-area';
import { underlineLabel, underlineLabelOnDark } from '@/styles/interaction';

import type { ReactNode } from 'react';
import type {
  SystemItem,
  TagItem,
  UseFilterDraftReturn,
} from '@/components/blocks/FilterPanel';
import type { ScenarioCategoryCounts } from '../../interface';

type ScenarioFilterDialogProps = {
  systems: SystemItem[];
  tags: TagItem[];
  draftState: UseFilterDraftReturn;
  /** 確定済みの条件での件数（未確定の変更がないときのボタン表記に使う） */
  totalCount: number;
  queryLengthAlert: ReactNode;
  categoryCounts?: ScenarioCategoryCounts;
  onRequireLogin?: () => void;
  /** 適用して閉じる */
  onApply: () => void;
};

/**
 * ScenarioFilterDialog - 左ペインの上に重ねて開く絞り込みパネル
 *
 * Ark UI Dialog（非モーダル・Portal なし）の Positioner/Content。
 * Dialog.Root と Trigger は親（ScenarioCompactPane）が持つ。
 * Escape・閉じるボタン・外側の操作で閉じ、閉じるとトリガーへフォーカスを戻す（Ark 既定）。
 */
export const ScenarioFilterDialog = ({
  systems,
  tags,
  draftState,
  totalCount,
  queryLengthAlert,
  categoryCounts,
  onRequireLogin,
  onApply,
}: ScenarioFilterDialogProps) => {
  // 未確定の変更がある間は件数が分からないため、件数ではなく「適用」と表記する
  const applyLabel = draftState.isDirty
    ? 'この条件で表示'
    : `${totalCount}件を表示`;

  return (
    <Dialog.Positioner className={styles.dialogPositioner}>
      <Dialog.Content className={styles.dialogContent}>
        <div className={styles.dialogHeader}>
          <Dialog.Title className={styles.dialogTitle}>絞り込み</Dialog.Title>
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
          className={styles.dialogBody}
          viewportClassName={styles.dialogBodyViewport}
        >
          <FilterPanel
            variant="sidebar"
            systems={systems}
            tags={tags}
            filterState={draftState}
            showClear={false}
            {...(categoryCounts ? { categoryCounts } : {})}
            {...(onRequireLogin ? { onRequireLogin } : {})}
          />
        </ScrollArea>

        <div className={styles.dialogFeedback}>{queryLengthAlert}</div>
        <div className={styles.dialogFooter}>
          <Button
            type="button"
            size="md"
            variant="subtle"
            status="secondary"
            className="group"
            onClick={draftState.clearAll}
          >
            <span className={underlineLabel}>リセット</span>
          </Button>
          <Button type="button" size="md" className="group" onClick={onApply}>
            <span className={underlineLabelOnDark}>{applyLabel}</span>
          </Button>
        </div>
      </Dialog.Content>
    </Dialog.Positioner>
  );
};
