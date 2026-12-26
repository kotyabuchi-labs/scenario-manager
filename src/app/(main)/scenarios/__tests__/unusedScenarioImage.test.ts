import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isScenarioImageUsed } from '../adapter';
import { deleteUnusedScenarioImage } from '../unusedScenarioImage';

import { err, ok } from '@/types/result';

const { remove } = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: { SCENARIO_IMAGES: { delete: remove } },
  }),
}));
vi.mock('../adapter');

const BASE = 'https://images.example.test';
const KEY = 'scenarios/1766600000000-0f8fad5b-d9cb-469f-a165-70867728950e.png';

describe('deleteUnusedScenarioImage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('R2_PUBLIC_URL', BASE);
    vi.mocked(isScenarioImageUsed).mockResolvedValue(ok(false));
  });

  it('どのシナリオからも使われていない画像を消す', async () => {
    await deleteUnusedScenarioImage(`${BASE}/${KEY}`);
    expect(remove).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it(
    '使われている画像と、使われているか確かめられない画像は残す',
    { meta: { commonEvidence: ['scenario-image-cleanup-unknown'] } },
    async () => {
      vi.mocked(isScenarioImageUsed).mockResolvedValueOnce(ok(true));
      await deleteUnusedScenarioImage(`${BASE}/${KEY}`);
      vi.mocked(isScenarioImageUsed).mockResolvedValueOnce(
        err(new Error('db down')),
      );
      await deleteUnusedScenarioImage(`${BASE}/${KEY}`);
      expect(remove).not.toHaveBeenCalled();
    },
  );

  it('アップロードした画像でない URL は、問い合わせずに残す', async () => {
    for (const url of [
      null,
      undefined,
      '',
      `https://example.com/${KEY}`,
      `${BASE}.example.com/${KEY}`,
      `${BASE}/avatars/01ARZ3NDEKTSV4RRFFQ69G5FAV/0123456789abcdef0123456789abcdef.png`,
      `${BASE}/scenarios/../avatars/a.png`,
      `${BASE}/${KEY}?v=1`,
    ])
      await deleteUnusedScenarioImage(url);
    expect(isScenarioImageUsed).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('消せなくても、呼び出し元の処理は止めない', async () => {
    remove.mockRejectedValueOnce(new Error('R2 down'));
    await expect(
      deleteUnusedScenarioImage(`${BASE}/${KEY}`),
    ).resolves.toBeUndefined();
  });
});
