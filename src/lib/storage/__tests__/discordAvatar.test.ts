import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteAllAvatars,
  deleteAvatar,
  getAvatar,
  syncDiscordAvatar,
} from '../discordAvatar';
import {
  getDiscordAvatarHash,
  isAvatarKey,
  isAvatarPath,
  toAvatarKey,
} from '../discordAvatarRules';

const { getCloudflareContext, put, deleteObject, get, list } = vi.hoisted(
  () => ({
    getCloudflareContext: vi.fn(),
    put: vi.fn(),
    deleteObject: vi.fn(),
    get: vi.fn(),
    list: vi.fn(),
  }),
);

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext }));

const USER_ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const OLD_HASH = '95e106967f6c7a33a38918ec267d72b1';
const NEW_HASH = '8c85bf4ea0a17e2ece14a747121ea01d';
const discordUrl = (hash: string) =>
  `https://cdn.discordapp.com/avatars/232836165449940993/${hash}.png`;
const avatarPath = (hash: string, ext = 'png') =>
  `/api/avatars/${USER_ID}/${hash}.${ext}`;

const imageResponse = (contentType: string, size = 8) =>
  new Response(new Uint8Array(size), {
    status: 200,
    headers: { 'content-type': contentType },
  });

describe('Discord のアイコンの URL とキー', () => {
  it('アイコンの URL からハッシュを取り出す', () => {
    expect(getDiscordAvatarHash(discordUrl(NEW_HASH))).toBe(NEW_HASH);
    expect(
      getDiscordAvatarHash(`${discordUrl(`a_${NEW_HASH}`)}?size=256`),
    ).toBe(`a_${NEW_HASH}`);
  });

  it('既定のアイコンやほかの URL ではハッシュを返さない', () => {
    expect(
      getDiscordAvatarHash('https://cdn.discordapp.com/embed/avatars/3.png'),
    ).toBeNull();
    expect(getDiscordAvatarHash('https://example.com/a.png')).toBeNull();
  });

  it('写したアイコンの経路を R2 のキーに直す', () => {
    expect(toAvatarKey(avatarPath(NEW_HASH))).toBe(
      `avatars/${USER_ID}/${NEW_HASH}.png`,
    );
    expect(toAvatarKey(discordUrl(NEW_HASH))).toBeNull();
    expect(toAvatarKey(`/api/avatars/${USER_ID}/../x.png`)).toBeNull();
  });

  it('写したアイコンの経路だけを見分ける', () => {
    expect(isAvatarPath(avatarPath(NEW_HASH))).toBe(true);
    expect(isAvatarPath(discordUrl(NEW_HASH))).toBe(false);
    expect(isAvatarPath('/scenario-image.jpg')).toBe(false);
  });

  it('キーの形式に合わないものは写したアイコンとみなさない', () => {
    expect(isAvatarKey(`avatars/${USER_ID}/${NEW_HASH}.png`)).toBe(true);
    expect(isAvatarKey(`avatars/${USER_ID}/${NEW_HASH}.svg`)).toBe(false);
    expect(isAvatarKey(`scenarios/${USER_ID}/${NEW_HASH}.png`)).toBe(false);
  });
});

describe('syncDiscordAvatar', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NODE_ENV', 'production');
    getCloudflareContext.mockReturnValue({
      env: { SCENARIO_IMAGES: { put, delete: deleteObject, get } },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('同じハッシュを写してあれば、Discord に問い合わせずいまの値を返す', async () => {
    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: avatarPath(NEW_HASH),
    });

    expect(result).toEqual({ success: true, data: avatarPath(NEW_HASH) });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('アイコンが変わっていれば R2 に写し、新しい経路を返す', async () => {
    fetchMock.mockResolvedValue(imageResponse('image/png'));

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: avatarPath(OLD_HASH),
    });

    expect(result).toEqual({ success: true, data: avatarPath(NEW_HASH) });
    expect(fetchMock).toHaveBeenCalledWith(
      new URL(`${discordUrl(NEW_HASH)}?size=256`),
      expect.anything(),
    );
    expect(put).toHaveBeenCalledWith(
      `avatars/${USER_ID}/${NEW_HASH}.png`,
      expect.any(ArrayBuffer),
      { httpMetadata: { contentType: 'image/png' } },
    );
  });

  it('画像の無い人のアイコンも R2 に写す（拡張子は中身の形式で決める）', async () => {
    fetchMock.mockResolvedValue(imageResponse('image/webp'));

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: null,
    });

    expect(result).toEqual({
      success: true,
      data: avatarPath(NEW_HASH, 'webp'),
    });
  });

  it('既定のアイコンは写さず、画像なしを返す', async () => {
    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: 'https://cdn.discordapp.com/embed/avatars/3.png',
      currentImage: avatarPath(OLD_HASH),
    });

    expect(result).toEqual({ success: true, data: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Discord のアイコンが無ければ、いまの値を変えない', async () => {
    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: null,
      currentImage: avatarPath(OLD_HASH),
    });

    expect(result).toEqual({ success: true, data: avatarPath(OLD_HASH) });
  });

  it.each([
    avatarPath(OLD_HASH),
    null,
  ])('開発環境では写さず、いまの値を変えない（%s）', async (currentImage) => {
    vi.stubEnv('NODE_ENV', 'development');

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage,
    });

    expect(result).toEqual({ success: true, data: currentImage });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Discord から取れなければ失敗を返し、R2 には書かない', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: null,
    });

    expect(result.success).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('画像でない応答は写さない', async () => {
    fetchMock.mockResolvedValue(imageResponse('text/html'));

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: null,
    });

    expect(result.success).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('5MB を超える画像は写さない', async () => {
    fetchMock.mockResolvedValue(
      imageResponse('image/png', 5 * 1024 * 1024 + 1),
    );

    const result = await syncDiscordAvatar({
      userId: USER_ID,
      discordAvatarUrl: discordUrl(NEW_HASH),
      currentImage: null,
    });

    expect(result.success).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });
});

describe('deleteAvatar と getAvatar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCloudflareContext.mockReturnValue({
      env: { SCENARIO_IMAGES: { put, delete: deleteObject, get } },
    });
  });

  it('写したアイコンだけを R2 から消す', async () => {
    await expect(deleteAvatar(avatarPath(OLD_HASH), USER_ID)).resolves.toEqual({
      success: true,
      data: undefined,
    });
    expect(deleteObject).toHaveBeenCalledWith(
      `avatars/${USER_ID}/${OLD_HASH}.png`,
    );

    await deleteAvatar(discordUrl(OLD_HASH), USER_ID);
    expect(deleteObject).toHaveBeenCalledTimes(1);
  });

  it('ほかの人のアイコンの経路は消さない', async () => {
    const otherUserImage = `/api/avatars/01JZZZZZZZZZZZZZZZZZZZZZZZ/${OLD_HASH}.png`;

    await expect(deleteAvatar(otherUserImage, USER_ID)).resolves.toEqual({
      success: true,
      data: undefined,
    });
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('形式に合わないキーは取り出さない', async () => {
    const result = await getAvatar('scenarios/x.png');

    expect(result.success).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });
});

describe('deleteAllAvatars', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCloudflareContext.mockReturnValue({
      env: { SCENARIO_IMAGES: { list, delete: deleteObject } },
    });
  });

  it('この利用者のアイコンだけを、すべて消す', async () => {
    const keys = [OLD_HASH, NEW_HASH].map(
      (hash) => `avatars/${USER_ID}/${hash}.png`,
    );
    list.mockResolvedValue({ objects: keys.map((key) => ({ key })) });

    await expect(deleteAllAvatars(USER_ID)).resolves.toMatchObject({
      success: true,
    });
    expect(list).toHaveBeenCalledExactlyOnceWith({
      prefix: `avatars/${USER_ID}/`,
    });
    expect(deleteObject).toHaveBeenCalledExactlyOnceWith(keys);
  });

  it('無ければ何もせず、R2 に失敗したら失敗を返す', async () => {
    list.mockResolvedValueOnce({ objects: [] });
    await expect(deleteAllAvatars(USER_ID)).resolves.toMatchObject({
      success: true,
    });
    expect(deleteObject).not.toHaveBeenCalled();

    list.mockRejectedValueOnce(new Error('R2'));
    await expect(deleteAllAvatars(USER_ID)).resolves.toMatchObject({
      success: false,
    });
  });
});
