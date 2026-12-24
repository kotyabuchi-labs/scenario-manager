import { type RefObject, useEffect, useState } from 'react';
import {
  ArrowLineDown,
  ArrowLineUp,
  Selection,
} from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { ElementSummary } from '@/components/blocks/FeedbackElement';
import { Button } from '@/components/elements/button/button';

import type { ElementDescription } from './describeElement';

type PickerGuideProps = {
  /** 指で選んで、まだ決めていない要素。無ければ選び方を出す */
  candidate: ElementDescription | null;
  onConfirm: () => void;
  onCancel: () => void;
  /** 選ぶ操作が始まったときに、フォーカスを移すボタン */
  cancelButtonRef: RefObject<HTMLButtonElement | null>;
};

/** 選び方の案内と、やめる・決めるボタン */
export const PickerGuide = ({
  candidate,
  onConfirm,
  onCancel,
  cancelButtonRef,
}: PickerGuideProps) => {
  const [isMessageShown, setIsMessageShown] = useState(false);
  const [isOnTop, setIsOnTop] = useState(false);

  useEffect(() => {
    cancelButtonRef.current?.focus();
    // 読み上げさせるため、output（role="status"）を出してから文を入れる
    const frame = requestAnimationFrame(() => setIsMessageShown(true));
    return () => cancelAnimationFrame(frame);
  }, [cancelButtonRef]);

  return (
    <section aria-label="要素の選択" className={styles.guide({ isOnTop })}>
      <output className={styles.guideStatus}>
        {!isMessageShown ? null : !isNil(candidate) ? (
          <ElementSummary label={candidate.label} kind={candidate.kind} />
        ) : (
          <>
            <Selection size={24} className={styles.guideIcon} aria-hidden />
            <span className={styles.guideText}>
              <strong className={styles.guideTitle}>
                フィードバックに添える要素を
                <span className={styles.guideForMobile}>タップ</span>
                <span className={styles.guideForDesktop}>選んでください</span>
              </strong>
              <span className={styles.guideHint}>
                クリックで選ぶ ・ Tab と Enter でも選べる ・ Esc でキャンセル
              </span>
            </span>
          </>
        )}
      </output>
      <div className={styles.guideActions}>
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          aria-label={isOnTop ? '案内を下へ移す' : '案内を上へ移す'}
          className={styles.guideMoveButton}
          onClick={() => setIsOnTop((current) => !current)}
        >
          {isOnTop ? (
            <ArrowLineDown size={20} aria-hidden />
          ) : (
            <ArrowLineUp size={20} aria-hidden />
          )}
        </Button>
        <Button
          ref={cancelButtonRef}
          type="button"
          variant="subtle"
          status="secondary"
          className={styles.guideCancelButton}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        {isNil(candidate) ? null : (
          <Button
            type="button"
            className={styles.guideConfirmButton}
            onClick={onConfirm}
          >
            この要素を選ぶ
          </Button>
        )}
      </div>
    </section>
  );
};
