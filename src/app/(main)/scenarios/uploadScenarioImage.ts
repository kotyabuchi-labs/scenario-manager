import { err, ok, type Result } from '@/types/result';

const UPLOAD_FAILED_MESSAGE = '画像のアップロードに失敗しました';

/**
 * シナリオの画像を /api/upload に送り、保存先の URL を返す（手入力と URL からの取り込みで共通）。
 * サーバーが返したエラーの文言があればそれを、無ければ共通の文言を失敗として返す。
 */
export const uploadScenarioImage = async (
  file: File,
): Promise<Result<string>> => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    const uploadResult = (await response.json()) as {
      url?: string;
      error?: string;
    };

    if (!response.ok) {
      return err(new Error(uploadResult.error ?? UPLOAD_FAILED_MESSAGE));
    }

    return ok(uploadResult.url ?? '');
  } catch {
    return err(new Error(UPLOAD_FAILED_MESSAGE));
  }
};
