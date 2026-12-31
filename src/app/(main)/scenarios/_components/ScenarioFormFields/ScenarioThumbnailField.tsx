'use client';

import { type ComponentProps, useId, useRef, useState } from 'react';
import { ImageSquare } from '@phosphor-icons/react/ssr';
import Image from 'next/image';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import {
  FileUpload,
  type FileUploadFileAcceptDetails,
} from '@/components/elements/file-upload';
import { FormField } from '@/components/elements/form-field';

const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_HINT = 'JPEG・PNG・WebP・GIF、5MBまで';
const IMAGE_REJECTION = {
  message: 'JPEG・PNG・WebP・GIF形式の5MB以下の画像を選んでください',
};

type ScenarioThumbnailFieldProps = {
  value?: string | null | undefined;
  onChange: (details: FileUploadFileAcceptDetails) => void;
  onRemove: () => void;
  error?: ComponentProps<typeof FormField>['error'];
};

/** サムネイルを選択し、呼び出し側が用意した画像をプレビューする。 */
export const ScenarioThumbnailField = ({
  value,
  onChange,
  onRemove,
  error,
}: ScenarioThumbnailFieldProps) => {
  const [wasRejected, setWasRejected] = useState(false);
  const shouldRestoreFocus = useRef(false);
  const errorId = useId();
  const fieldError = wasRejected ? IMAGE_REJECTION : error;
  const usageId = `${errorId}-usage`;
  const description = fieldError?.message ? `${usageId} ${errorId}` : usageId;

  const handleRemove = () => {
    shouldRestoreFocus.current = true;
    setWasRejected(false);
    onRemove();
  };

  return (
    <div className={styles.thumbnailField}>
      <FormField
        label="サムネイル画像"
        hint={IMAGE_HINT}
        error={fieldError}
        errorId={errorId}
      >
        {isNil(value) ? (
          <FileUpload
            variant="thumbnail"
            triggerLabel="画像を選ぶ"
            triggerIcon={<ImageSquare size={28} aria-hidden />}
            aria-describedby={description}
            triggerRef={(trigger) => {
              if (!isNil(trigger) && shouldRestoreFocus.current) {
                shouldRestoreFocus.current = false;
                trigger.focus();
              }
            }}
            accept={ACCEPTED_IMAGE_TYPES}
            maxFileSize={MAX_IMAGE_SIZE}
            onFileAccept={(details) => {
              setWasRejected(false);
              onChange(details);
            }}
            onFileReject={() => setWasRejected(true)}
          />
        ) : (
          <div className={styles.thumbnailPreview}>
            <Image
              src={value}
              alt="サムネイル画像のプレビュー"
              fill
              unoptimized
              className={styles.thumbnailImage}
            />
            <Button
              type="button"
              size="xs"
              variant="solid"
              status="secondary"
              className={styles.thumbnailRemove}
              onClick={handleRemove}
              aria-label="サムネイル画像を外す"
              aria-describedby={description}
            >
              外す
            </Button>
          </div>
        )}
        <p id={usageId} className={styles.thumbnailUsage}>
          ご自身で作成した画像か、掲載を許可された画像を使用してください。
        </p>
      </FormField>
    </div>
  );
};
