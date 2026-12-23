/** 保存できる画像の形式と、保存するファイル名の拡張子 */
export const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const;

/** 先頭バイトがこの並びと一致するか（offset から比べる） */
const startsWithBytes = (
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0,
): boolean => signature.every((byte, index) => bytes[offset + index] === byte);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
/** "GIF87a" と "GIF89a" */
const GIF_SIGNATURES = [
  [0x47, 0x49, 0x46, 0x38, 0x37, 0x61],
  [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
];
/** "RIFF" と、8バイト目からの "WEBP" */
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];
const WEBP_SIGNATURE_OFFSET = 8;

/** ファイルの先頭バイトから画像の形式を判定する。JPEG・PNG・WebP・GIF のどれでもなければ null。 */
export const detectImageType = (bytes: Uint8Array): ImageType | null => {
  if (startsWithBytes(bytes, PNG_SIGNATURE)) return 'image/png';
  if (startsWithBytes(bytes, JPEG_SIGNATURE)) return 'image/jpeg';
  if (GIF_SIGNATURES.some((signature) => startsWithBytes(bytes, signature)))
    return 'image/gif';
  if (
    startsWithBytes(bytes, RIFF_SIGNATURE) &&
    startsWithBytes(bytes, WEBP_SIGNATURE, WEBP_SIGNATURE_OFFSET)
  )
    return 'image/webp';
  return null;
};

type ImageType = keyof typeof IMAGE_EXTENSIONS;
export type { ImageType };
