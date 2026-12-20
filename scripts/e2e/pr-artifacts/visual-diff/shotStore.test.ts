import { describe, expect, it, vi } from 'vitest';

import { captureWithStore } from './shotStore';

import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const KEY = 'a'.repeat(64);
const viewport = { width: 100, height: 80, label: '小' };
const captured = {
  status: 'captured' as const,
  shot: { viewport, png: Buffer.from('png'), jpeg: Buffer.from('jpeg') },
};

describe('captureWithStore', () => {
  it('同じ鍵の撮影があれば撮らずに使い、次のキャッシュにも書き出す', async () => {
    const first = await mkdtemp(join(tmpdir(), 'shots-'));
    const second = await mkdtemp(join(tmpdir(), 'shots-'));
    await captureWithStore(
      { inputDir: null, outputDir: first },
      KEY,
      async () => captured,
    );
    const capture = vi.fn(async () => captured);

    const result = await captureWithStore(
      { inputDir: first, outputDir: second },
      KEY,
      capture,
    );

    expect(capture).not.toHaveBeenCalled();
    expect(result).toEqual({ result: captured, reused: true });
    expect((await readdir(second)).sort()).toEqual([
      `${KEY}.jpg`,
      `${KEY}.json`,
      `${KEY}.png`,
    ]);
  });

  it('撮れなかった結果は残さない', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'shots-'));
    const failed = {
      status: 'failed' as const,
      reason: '時間切れ',
      viewport: null,
    };

    await captureWithStore(
      { inputDir: null, outputDir: dir },
      KEY,
      async () => failed,
    );

    expect(await readdir(dir)).toEqual([]);
  });

  it('鍵の形が違えばファイルに触れずに止める', async () => {
    await expect(
      captureWithStore(
        { inputDir: null, outputDir: null },
        '../x',
        async () => captured,
      ),
    ).rejects.toThrow('撮影の鍵の形が違う');
  });
});
