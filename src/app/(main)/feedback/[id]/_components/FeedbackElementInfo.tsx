'use client';

import { useId } from 'react';
import { ArrowSquareOut, Copy, ImageBroken } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';
import { useImageLoadError } from './useImageLoadError';

import { ElementSummary } from '@/components/blocks/FeedbackElement';
import * as elementStyles from '@/components/blocks/FeedbackElement/styles';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard';
import { formatMonthDayTimeJst } from '@/lib/formatters';

import type { FeedbackElementDetail } from '../../interface';

type FeedbackElementInfoProps = {
  element: FeedbackElementDetail;
  /** 要素を選んで送った日時（ISO） */
  pickedAt: string;
};

/** 投稿に添えられた、画面の要素の見た目と場所。運営だけに見せる。 */
export const FeedbackElementInfo = ({
  element: {
    label,
    kind,
    selector,
    positionX,
    positionY,
    width,
    height,
    imageUrl,
  },
  pickedAt,
}: FeedbackElementInfoProps) => {
  const headingId = useId();
  const { hasLoadError, imageRef, handleError } = useImageLoadError();
  const { copyResult, copy } = useCopyToClipboard();

  const shownImageUrl = hasLoadError ? null : imageUrl;

  const handleCopy = () => copy(selector);

  return (
    <section aria-labelledby={headingId} className={styles.adminInfo}>
      <div className={styles.adminInfo_header}>
        <h3 id={headingId} className={styles.adminInfo_title}>
          選ばれた要素
        </h3>
        <Badge size="xs" variant="subtle">
          <time dateTime={pickedAt}>{formatMonthDayTimeJst(pickedAt)}</time>{' '}
          時点
        </Badge>
        {isNil(shownImageUrl) ? null : (
          <span className={styles.adminElement_open}>
            <a
              href={shownImageUrl}
              target="_blank"
              rel="noopener"
              aria-label="拡大（選ばれた要素とその周りの見た目を新しいタブで開く）"
              className={styles.adminInfo_link}
            >
              拡大
              <ArrowSquareOut size={13} aria-hidden="true" />
            </a>
          </span>
        )}
      </div>
      <div className={elementStyles.elementFrame()}>
        {isNil(shownImageUrl) ? (
          <span className={elementStyles.elementPlaceholder}>
            <ImageBroken size={18} aria-hidden="true" />
            見た目の画像を表示できません
          </span>
        ) : (
          // キーボードでは、同じ画像を開く「拡大」だけに止まる
          <a
            href={shownImageUrl}
            target="_blank"
            rel="noopener"
            tabIndex={-1}
            aria-label="選ばれた要素とその周りの見た目（新しいタブで開く）"
            className={styles.adminElement_imageLink}
          >
            {/* biome-ignore lint/performance/noImgElement: 認証付きの画像を最適化サーバーから取得できないため */}
            <img
              ref={imageRef}
              className={elementStyles.elementPreview}
              src={shownImageUrl}
              alt="選ばれた要素とその周りの見た目"
              loading="lazy"
              onError={handleError}
            />
          </a>
        )}
      </div>
      <p>
        <ElementSummary label={label} kind={kind} isWrapped />
      </p>
      <dl className={styles.adminInfo_list}>
        <div className={styles.adminInfo_row}>
          <dt className={styles.adminInfo_label}>位置</dt>
          <dd className={styles.adminInfo_value}>
            {`左から ${positionX} ・ 上から ${positionY}`}
          </dd>
        </div>
        <div className={styles.adminInfo_row}>
          <dt className={styles.adminInfo_label}>大きさ</dt>
          <dd className={styles.adminInfo_value}>{`${width} × ${height}`}</dd>
        </div>
      </dl>
      <div className={styles.adminElement_selector}>
        <span className={styles.adminInfo_label}>CSS セレクタ</span>
        <code className={styles.adminElement_code}>{selector}</code>
        <div className={styles.adminElement_copy}>
          <span aria-live="polite" className={styles.adminSection_result()}>
            {copyResult === 'success' ? 'コピーしました' : null}
          </span>
          <span
            role="alert"
            className={styles.adminSection_result({ isError: true })}
          >
            {copyResult === 'error' ? 'コピーできませんでした' : null}
          </span>
          <Button
            type="button"
            variant="ghost"
            status="secondary"
            size="sm"
            aria-label="CSS セレクタをコピー"
            prefix={<Copy size={15} aria-hidden />}
            onClick={handleCopy}
          >
            コピー
          </Button>
        </div>
      </div>
    </section>
  );
};
