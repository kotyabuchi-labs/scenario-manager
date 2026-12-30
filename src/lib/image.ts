/**
 * 画像のリサイズ・圧縮ユーティリティ
 */

import { isNil } from 'ramda';

type ResizeOptions = {
  /** 出力サイズ（正方形） */
  size?: number;
  /** JPEG品質（0-1） */
  quality?: number;
  /** 出力形式 */
  format?: 'image/jpeg' | 'image/webp';
};

const DEFAULT_OPTIONS: Required<ResizeOptions> = {
  size: 600,
  quality: 0.8,
  format: 'image/jpeg',
};

/**
 * 画像ファイルを読み込んでImageオブジェクトを返す
 */
const loadImage = (file: File): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      reject(new Error('画像を読み込めませんでした'));
    };
    img.src = URL.createObjectURL(file);
  });
};

/**
 * Canvasを使って画像をリサイズ（センタークロップ）
 */
const resizeWithCanvas = (
  img: HTMLImageElement,
  size: number,
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context を取得できませんでした');
  }

  // アスペクト比を維持してセンタークロップ
  const srcSize = Math.min(img.width, img.height);
  const srcX = (img.width - srcSize) / 2;
  const srcY = (img.height - srcSize) / 2;

  // 高品質なリサイズのための設定
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, size, size);

  return canvas;
};

/**
 * CanvasをBlobに変換
 */
const canvasToBlob = (
  canvas: HTMLCanvasElement,
  format: string,
  quality: number,
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('画像を変換できませんでした'));
        }
      },
      format,
      quality,
    );
  });
};

/**
 * 画像ファイルをリサイズ・圧縮する
 *
 * @param file - 元の画像ファイル
 * @param options - リサイズオプション
 * @returns リサイズ・圧縮された画像ファイル
 *
 * @example
 * const resizedFile = await resizeImage(originalFile, { size: 600, quality: 0.8 });
 */
export const resizeImage = async (
  file: File,
  options: ResizeOptions = {},
): Promise<File> => {
  const { size, quality, format } = { ...DEFAULT_OPTIONS, ...options };

  // 画像を読み込み
  const img = await loadImage(file);

  // 元画像が指定サイズ以下の場合はそのまま返す（ただし形式は変換）
  const needsResize = img.width > size || img.height > size;
  const targetSize = needsResize ? size : Math.min(img.width, img.height);

  // リサイズ
  const canvas = resizeWithCanvas(img, targetSize);

  // 圧縮してBlobに変換
  const blob = await canvasToBlob(canvas, format, quality);

  // 拡張子を決定
  const ext = format === 'image/webp' ? 'webp' : 'jpg';
  const baseName = file.name.replace(/\.[^.]+$/, '');

  // Fileオブジェクトとして返す
  return new File([blob], `${baseName}.${ext}`, { type: format });
};

/**
 * 画像リサイズのデフォルト設定
 */
export const IMAGE_RESIZE_CONFIG = {
  size: DEFAULT_OPTIONS.size,
  quality: DEFAULT_OPTIONS.quality,
  format: DEFAULT_OPTIONS.format,
  maxOriginalSize: 5 * 1024 * 1024, // 5MB
} as const;

/** 画像を拡大せず、縦横比を保って指定の長辺に収める。 */
export const fitWithin = (
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } => {
  const longestSide = Math.max(width, height);
  if (longestSide <= maxSide) {
    return { width, height };
  }

  const scale = Math.floor(maxSide) / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

const drawScaled = (
  source: CanvasImageSource,
  width: number,
  height: number,
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (isNil(ctx)) {
    throw new Error('Canvas 2D context を取得できませんでした');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
};

/** 縦横比を保つ縮小での、圧縮の質 */
const KEEP_ASPECT_QUALITY = 0.85;

type ResizeKeepAspectOptions = Omit<ResizeOptions, 'size'> & {
  maxSide?: number;
};

/** 画像全体を長辺の上限に収め、指定形式へ変換する。 */
export const resizeImageKeepAspect = async (
  file: File,
  {
    maxSide = 1920,
    quality = KEEP_ASPECT_QUALITY,
    format = 'image/webp',
  }: ResizeKeepAspectOptions = {},
): Promise<File> => {
  const img = await loadImage(file);
  const { width, height } = fitWithin(
    img.naturalWidth,
    img.naturalHeight,
    maxSide,
  );
  const canvas = drawScaled(img, width, height);
  const blob = await canvasToBlob(canvas, format, quality);
  if (blob.type !== format) {
    throw new Error('指定された形式に変換できませんでした');
  }

  const ext = format === 'image/webp' ? 'webp' : 'jpg';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}.${ext}`, { type: format });
};

/** 縮める割合。前から順に試し、上限に収まったところで使う */
const SHRINK_STEPS = [1, 0.75, 0.5, 0.35, 0.25] as const;

/** 描いた画像を、上限のバイト数に収まるまで縮めてファイルにする。 */
export const encodeWithin = async (
  canvas: HTMLCanvasElement,
  name: string,
  maxBytes: number,
): Promise<File> => {
  for (const step of SHRINK_STEPS) {
    const { width, height } = fitWithin(
      canvas.width,
      canvas.height,
      Math.max(canvas.width, canvas.height) * step,
    );
    // WebP を書き出せないブラウザーでは PNG になる
    const blob = await canvasToBlob(
      drawScaled(canvas, width, height),
      'image/webp',
      KEEP_ASPECT_QUALITY,
    );
    if (blob.size <= maxBytes) {
      return new File([blob], name, { type: blob.type });
    }
  }
  throw new Error('画像を上限の大きさに収められませんでした');
};
