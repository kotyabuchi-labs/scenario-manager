'use client';

import {
  FileUpload as ArkFileUpload,
  type FileUploadFileAcceptDetails,
  type FileUploadFileChangeDetails,
  type FileUploadFileRejectDetails,
  type FileUploadRootProps,
} from '@ark-ui/react/file-upload';
import { File, Trash, UploadSimple } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import type { ReactNode, Ref } from 'react';

type FileUploadProps = {
  /** ファイル選択操作の表示形式 */
  variant?: 'dropzone' | 'button' | 'thumbnail';
  /** ボタン型・サムネイル型のラベル */
  triggerLabel?: string;
  /** ボタン型・サムネイル型でラベルの前に表示するアイコン */
  triggerIcon?: ReactNode;
  /** ボタン型・サムネイル型のトリガー要素（フォーカスを戻す先など） */
  triggerRef?: Ref<HTMLButtonElement>;
  /** ファイル選択ボタンに結び付ける説明やエラーの ID */
  'aria-describedby'?: string | undefined;
  /** ファイル変更時のコールバック */
  onFileChange?: (details: FileUploadFileChangeDetails) => void;
  /** ファイル受け入れ時のコールバック */
  onFileAccept?: (details: FileUploadFileAcceptDetails) => void;
  /** ファイル拒否時のコールバック */
  onFileReject?: (details: FileUploadFileRejectDetails) => void;
  /** 許可するファイルタイプ（MIME type） */
  accept?: string | string[];
  /** 最大ファイルサイズ（バイト） */
  maxFileSize?: number;
  /** 最大ファイル数 */
  maxFiles?: number;
  /** 複数選択を許可 */
  multiple?: boolean;
  /** ラベル */
  label?: string;
  /** ドロップゾーンのテキスト */
  dropzoneText?: string;
  /** ヒントテキスト */
  hint?: string;
  /** 無効状態 */
  disabled?: boolean;
  /** 入力要素の名前 */
  name?: string;
  /** コンパクトモード（ドロップゾーンを小さく） */
  compact?: boolean;
  /** 正方形モード（ドロップゾーンを1:1比率にする） */
  square?: boolean;
} & Omit<FileUploadRootProps, 'onFileChange' | 'onFileAccept' | 'onFileReject'>;

/**
 * ファイルサイズをフォーマット
 */
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${Number.parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`;
};

/**
 * ファイルアップロードコンポーネント
 *
 * Ark UI FileUploadをベースに、プロジェクトのデザインシステムに合わせてスタイリング
 *
 * @example
 * <FileUpload
 *   onFileChange={(details) => setFiles(details.acceptedFiles)}
 *   accept="image/*"
 *   maxFileSize={5 * 1024 * 1024} // 5MB
 *   maxFiles={3}
 *   dropzoneText="画像をドラッグ＆ドロップ"
 *   hint="PNG, JPG, GIF (最大5MB)"
 * />
 */
export const FileUpload = ({
  variant = 'dropzone',
  triggerLabel = 'ファイルを選択',
  triggerIcon,
  triggerRef,
  'aria-describedby': ariaDescribedBy,
  acceptedFiles,
  onFileChange,
  onFileAccept,
  onFileReject,
  accept,
  maxFileSize,
  maxFiles = 1,
  multiple = false,
  label,
  dropzoneText = 'ファイルをドラッグ&ドロップ',
  hint,
  disabled,
  name,
  compact = false,
  square = false,
  ...rest
}: FileUploadProps) => {
  const acceptArray = isNil(accept)
    ? undefined
    : Array.isArray(accept)
      ? accept
      : [accept];

  return (
    <ArkFileUpload.Root
      acceptedFiles={acceptedFiles}
      onFileChange={onFileChange}
      onFileAccept={onFileAccept}
      onFileReject={onFileReject}
      accept={acceptArray}
      maxFileSize={maxFileSize}
      maxFiles={maxFiles}
      disabled={disabled}
      name={name}
      className={
        square
          ? `${styles.fileUpload_root} ${styles.fileUpload_rootSquare}`
          : styles.fileUpload_root
      }
      {...rest}
    >
      {!isNil(label) && (
        <ArkFileUpload.Label className={styles.fileUpload_label}>
          {label}
        </ArkFileUpload.Label>
      )}
      {variant !== 'dropzone' ? (
        <ArkFileUpload.Trigger
          ref={triggerRef}
          aria-describedby={ariaDescribedBy}
          className={
            variant === 'thumbnail'
              ? styles.fileUpload_thumbnailTrigger
              : styles.fileUpload_buttonTrigger
          }
        >
          {triggerIcon}
          {triggerLabel}
        </ArkFileUpload.Trigger>
      ) : (
        <>
          <ArkFileUpload.Dropzone
            className={
              square
                ? `${styles.fileUpload_dropzone} ${styles.fileUpload_dropzoneSquare}`
                : styles.fileUpload_dropzone
            }
          >
            <UploadSimple
              size={compact ? 20 : 32}
              className={styles.fileUpload_icon}
            />
            <div className={styles.fileUpload_text}>{dropzoneText}</div>
            {!isNil(hint) && (
              <div className={styles.fileUpload_hint}>{hint}</div>
            )}
            <ArkFileUpload.Trigger
              className={styles.fileUpload_trigger}
              aria-describedby={ariaDescribedBy}
            >
              ファイルを選択
            </ArkFileUpload.Trigger>
          </ArkFileUpload.Dropzone>

          <ArkFileUpload.ItemGroup className={styles.fileUpload_itemGroup}>
            <ArkFileUpload.Context>
              {(context) =>
                context.acceptedFiles.map((file) => (
                  <ArkFileUpload.Item key={file.name} file={file}>
                    <div className={styles.fileUpload_item}>
                      <ArkFileUpload.ItemPreview
                        type="image/*"
                        className={styles.fileUpload_itemPreview}
                      >
                        <ArkFileUpload.ItemPreviewImage />
                      </ArkFileUpload.ItemPreview>
                      <ArkFileUpload.ItemPreview
                        type=".*"
                        className={styles.fileUpload_itemPreview}
                      >
                        <File
                          size={20}
                          className={styles.fileUpload_itemPreviewIcon}
                        />
                      </ArkFileUpload.ItemPreview>
                      <div className={styles.fileUpload_itemInfo}>
                        <ArkFileUpload.ItemName
                          className={styles.fileUpload_itemName}
                        />
                        <div className={styles.fileUpload_itemSize}>
                          {formatFileSize(file.size)}
                        </div>
                      </div>
                      <ArkFileUpload.ItemDeleteTrigger
                        className={styles.fileUpload_itemDeleteTrigger}
                      >
                        <Trash size={16} />
                      </ArkFileUpload.ItemDeleteTrigger>
                    </div>
                  </ArkFileUpload.Item>
                ))
              }
            </ArkFileUpload.Context>
          </ArkFileUpload.ItemGroup>
        </>
      )}

      <ArkFileUpload.HiddenInput
        aria-hidden={variant !== 'dropzone' || undefined}
      />
    </ArkFileUpload.Root>
  );
};

export type {
  FileUploadProps,
  FileUploadFileChangeDetails,
  FileUploadFileAcceptDetails,
  FileUploadFileRejectDetails,
};
