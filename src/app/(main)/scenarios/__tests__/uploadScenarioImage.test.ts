import { afterEach, describe, expect, it, vi } from 'vitest';

import { uploadScenarioImage } from '../uploadScenarioImage';

const file = new File(['image'], 'cover.png', { type: 'image/png' });

const respond = (status: number, body: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('uploadScenarioImage', () => {
  it('画像を /api/upload に送り、保存先の URL を返す', async () => {
    const fetchSpy = respond(200, { url: 'https://example.com/cover.png' });

    const result = await uploadScenarioImage(file);

    expect(result).toEqual({
      success: true,
      data: 'https://example.com/cover.png',
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/upload',
      expect.objectContaining({ method: 'POST' }),
    );
    const body = fetchSpy.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get('file')).toBeInstanceOf(File);
  });

  it('サーバーが失敗を返したら、その文言で失敗にする', async () => {
    respond(400, { error: 'ファイルが大きすぎます' });

    const result = await uploadScenarioImage(file);

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe('ファイルが大きすぎます');
  });

  it('ログインが切れていたら、その理由を付けて失敗にする', async () => {
    respond(401, { error: 'ログインが必要です' });

    const result = await uploadScenarioImage(file);

    expect(result).toEqual({
      success: false,
      error: { reason: 'unauthenticated', message: 'ログインが必要です' },
    });
  });

  it('失敗の文言が無ければ、共通の文言で失敗にする', async () => {
    respond(500, {});

    const result = await uploadScenarioImage(file);

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        'サムネイル画像をアップロードできませんでした',
      );
  });

  it('通信に失敗したら、共通の文言で失敗にする', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network'));

    const result = await uploadScenarioImage(file);

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.message).toBe(
        'サムネイル画像をアップロードできませんでした',
      );
  });
});
