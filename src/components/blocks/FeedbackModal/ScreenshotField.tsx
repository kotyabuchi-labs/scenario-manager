'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import {
  FileUpload,
  type FileUploadFileAcceptDetails,
} from '@/components/elements/file-upload';
import { resizeImageKeepAspect } from '@/lib/image';
import { FEEDBACK_SCREENSHOT_TYPES } from '@/lib/storage/feedbackScreenshotRules';

import type { FieldErrorProps } from '@/components/elements/field-error/field-error';

type ScreenshotFieldProps = {
  value: File | null | undefined;
  /** 縮小を終えたファイル、または外したときの null を渡す */
  onChange: (file: File | null) => void;
  /** 形式が合わないファイルを選んだとき */
  onReject: () => void;
  /** 画像の縮小中かどうか（送信ボタンを止めるため） */
  onPreparingChange: (isPreparing: boolean) => void;
  error: FieldErrorProps['error'];
  disabled: boolean;
};

type FocusTarget = 'trigger' | 'remove';

/**
 * フィードバックのスクリーンショット添付欄
 *
 * 選ぶ → 縮小 → プレビューと「外す」。アンマウント（種類の切り替え・モーダルを閉じる）で
 * 縮小中の処理を捨てる。
 */
export const ScreenshotField = ({
  value,
  onChange,
  onReject,
  onPreparingChange,
  error,
  disabled,
}: ScreenshotFieldProps) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const preparation = useRef<AbortController | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  // ボタンが差し替わった後にフォーカスを移す先
  const pendingFocus = useRef<FocusTarget | null>(null);
  const hasPreview = !isNil(value) && !isNil(previewUrl);

  useEffect(() => {
    if (isNil(value)) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  useEffect(() => {
    const target = pendingFocus.current;
    // 移す先のボタンが描画されてから移す
    if (isNil(target) || hasPreview !== (target === 'remove')) return;
    pendingFocus.current = null;
    (target === 'remove' ? removeButtonRef : triggerRef).current?.focus();
  }, [hasPreview]);

  useEffect(
    () => () => {
      preparation.current?.abort();
      onPreparingChange(false);
    },
    [onPreparingChange],
  );

  const updatePreparing = (next: boolean) => {
    setIsPreparing(next);
    onPreparingChange(next);
  };

  const handleSelect = async ({
    files: [file],
  }: FileUploadFileAcceptDetails) => {
    if (isNil(file)) return;

    preparation.current?.abort();
    const current = new AbortController();
    preparation.current = current;
    updatePreparing(true);

    const preparedFile = await resizeImageKeepAspect(file).catch(() => file);
    // 外したり選び直したりした後に、処理中だった画像を戻さない。
    if (current.signal.aborted) return;

    preparation.current = null;
    updatePreparing(false);
    pendingFocus.current = 'remove';
    onChange(preparedFile);
  };

  const handleRemove = () => {
    preparation.current?.abort();
    preparation.current = null;
    updatePreparing(false);
    pendingFocus.current = 'trigger';
    onChange(null);
  };

  return (
    <div className={styles.screenshot}>
      {hasPreview ? (
        <div className={styles.screenshotPreview}>
          {/* biome-ignore lint/performance/noImgElement: 選んだファイルの Object URL を表示するため */}
          <img
            className={styles.screenshotThumbnail}
            src={previewUrl}
            alt="添付するスクリーンショット"
          />
          <span className={styles.screenshotFilename}>{value.name}</span>
          <Button
            ref={removeButtonRef}
            type="button"
            variant="ghost"
            size="sm"
            aria-label="スクリーンショットを外す"
            disabled={disabled}
            onClick={handleRemove}
          >
            外す
          </Button>
        </div>
      ) : (
        // 縮小中も押せるままにする（無効にするとフォーカスが外れる。選び直せば前の処理は捨てる）
        <FileUpload
          variant="button"
          triggerRef={triggerRef}
          triggerLabel={
            isPreparing ? '画像を準備中…' : 'スクリーンショットを添付'
          }
          triggerIcon={<Camera size={18} aria-hidden />}
          accept={FEEDBACK_SCREENSHOT_TYPES.join(',')}
          minFileSize={1}
          disabled={disabled}
          onFileAccept={handleSelect}
          onFileReject={onReject}
        />
      )}
      <output className={styles.srOnly}>
        {isPreparing ? '画像を準備しています' : ''}
      </output>
      <FieldError error={error} />
    </div>
  );
};
