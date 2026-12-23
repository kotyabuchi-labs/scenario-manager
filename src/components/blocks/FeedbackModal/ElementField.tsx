import { useId } from 'react';
import { CursorClick, ImageBroken } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { AttachmentRemoveButton } from './AttachmentRemoveButton';
import { ElementSummary } from './ElementSummary';
import * as styles from './styles';
import { useObjectUrl } from './useObjectUrl';

import { Button } from '@/components/elements/button/button';
import { Spinner } from '@/components/elements/spinner/spinner';

import type { Ref } from 'react';
import type { FeedbackElement } from './schema';

type ElementFieldProps = {
  value: FeedbackElement | null | undefined;
  /** 見た目の画像を作っている間 */
  isPreparing: boolean;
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
      <div className={styles.elementFrame}>
        {isPreparing ? (
          <output className={styles.elementPlaceholder}>
            <Spinner size="sm" />
            見た目を準備しています
          </output>
        ) : isNil(value.image) ? (
          <p className={styles.elementPlaceholder}>
            <ImageBroken size={18} aria-hidden />
            見た目を表示できませんでした
          </p>
        ) : isNil(previewUrl) ? null : (
          // biome-ignore lint/performance/noImgElement: 作った画像の Object URL を表示するため
          <img
            className={styles.elementPreview}
            src={previewUrl}
            alt="選んだ要素の見た目"
          />
        )}
        <AttachmentRemoveButton
          ref={removeButtonRef}
          label="選んだ要素を外す"
          describedBy={summaryId}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      <ElementSummary id={summaryId} label={value.label} kind={value.kind} />
    </section>
  );
};
