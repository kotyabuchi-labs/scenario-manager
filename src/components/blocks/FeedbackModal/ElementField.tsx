import { useId } from 'react';
import { CursorClick, ImageBroken } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { AttachmentRemoveButton } from './AttachmentRemoveButton';
import * as styles from './styles';
import { useObjectUrl } from './useObjectUrl';

import { ElementSummary } from '@/components/blocks/FeedbackElement';
import * as elementStyles from '@/components/blocks/FeedbackElement/styles';
import { Button } from '@/components/elements/button/button';
import { Spinner } from '@/components/elements/spinner/spinner';

import type { Ref } from 'react';
import type { FeedbackElement } from './schema';

type ElementFieldProps = {
  value: FeedbackElement | null | undefined;
  /** 見た目の画像を作っている間 */
  isPreparing: boolean;
  /** 準備中・表示できなかったことを知らせる場所の id */
  statusId: string;
  onStart: () => void;
  onRemove: () => void;
  startButtonRef: Ref<HTMLButtonElement>;
  removeButtonRef: Ref<HTMLButtonElement>;
  disabled: boolean;
};

/** フィードバックに添える、画面の要素。選ぶ前は入口のボタン、選んだあとは見た目と文言・種類を出す。 */
export const ElementField = ({
  value,
  isPreparing,
  statusId,
  onStart,
  onRemove,
  startButtonRef,
  removeButtonRef,
  disabled,
}: ElementFieldProps) => {
  const summaryId = useId();
  const previewUrl = useObjectUrl(value?.image);

  if (isNil(value)) {
    return (
      <Button
        ref={startButtonRef}
        type="button"
        variant="ghost"
        status="secondary"
        size="sm"
        disabled={disabled}
        prefix={<CursorClick size={18} aria-hidden />}
        onClick={onStart}
      >
        画面の要素を選ぶ
      </Button>
    );
  }

  return (
    <section aria-label="選んだ要素" className={styles.selectedElement}>
      <div className={elementStyles.elementFrame({ isHeightKept: true })}>
        {/* 中身だけを差し替えて読み上げられるよう、枠は常に置く */}
        <output id={statusId} className={styles.elementStatus}>
          {isPreparing ? (
            <span className={elementStyles.elementPlaceholder}>
              <Spinner size="sm" />
              見た目を準備しています
            </span>
          ) : isNil(value.image) ? (
            <span className={elementStyles.elementPlaceholder}>
              <ImageBroken size={18} aria-hidden />
              見た目を表示できませんでした
            </span>
          ) : null}
        </output>
        {isNil(previewUrl) ? null : (
          // biome-ignore lint/performance/noImgElement: 作った画像の Object URL を表示するため
          <img
            className={elementStyles.elementPreview}
            src={previewUrl}
            alt="選んだ要素とその周りの見た目"
          />
        )}
        <AttachmentRemoveButton
          ref={removeButtonRef}
          label="選んだ要素を外す"
          describedBy={`${summaryId} ${statusId}`}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      <ElementSummary id={summaryId} label={value.label} kind={value.kind} />
    </section>
  );
};
