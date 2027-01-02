import { SCENARIO_IMAGE_UPLOAD_FAILED_MESSAGE } from '@/lib/storage/scenarioImages';
import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from '@/lib/saveFailureMessage';

/**
 * シナリオの画像を /api/upload に送り、保存先の URL を返す。
 * サーバーが返したエラーの文言があればそれを、無ければ共通の文言を失敗として返す。
 * ログインが切れていたときは、保存の失敗と同じ形で理由を付ける。
 */
export const uploadScenarioImage = async (
  file: File,
): Promise<Result<string, SaveFailure>> => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    // biome-ignore lint/plugin: まだ Hono に移していない API（ほかの route.ts とまとめて移す）
    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    const uploadResult = (await response.json()) as {
      url?: string;
      error?: string;
    };

    if (!response.ok) {
      const message =
        uploadResult.error ?? SCENARIO_IMAGE_UPLOAD_FAILED_MESSAGE;
      return err(
        response.status === 401
          ? { reason: 'unauthenticated', message }
          : { message },
      );
    }

    return ok(uploadResult.url ?? '');
  } catch {
    return err({ message: SCENARIO_IMAGE_UPLOAD_FAILED_MESSAGE });
  }
};
