import { isNil } from 'ramda';
import { z } from 'zod';

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { CaptureResult } from './capture';

const metaSchema = z.object({
  viewport: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    label: z.string(),
  }),
});

const KEY_PATTERN = /^[0-9a-f]{64}$/;

type ShotStore = {
  /** 前回までの撮影（Actions のキャッシュから戻したもの）。無ければ null */
  inputDir: string | null;
  /** この実行で使った撮影を書き出す先（次のキャッシュになる）。無ければ null */
  outputDir: string | null;
};

const paths = (dir: string, key: string) => ({
  meta: join(dir, `${key}.json`),
  png: join(dir, `${key}.png`),
  jpeg: join(dir, `${key}.jpg`),
});

/** 鍵の撮影を読む。無い・壊れているときは null（撮り直す）。 */
const load = async (
  dir: string,
  key: string,
): Promise<CaptureResult | null> => {
  const file = paths(dir, key);
  try {
    const [meta, png, jpeg] = await Promise.all([
      readFile(file.meta, 'utf8'),
      readFile(file.png),
      readFile(file.jpeg),
    ]);
    const { viewport } = metaSchema.parse(JSON.parse(meta));
    return { status: 'captured', shot: { viewport, png, jpeg } };
  } catch {
    return null;
  }
};

const save = async (dir: string, key: string, result: CaptureResult) => {
  if (result.status !== 'captured') return;
  const file = paths(dir, key);
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(file.meta, JSON.stringify({ viewport: result.shot.viewport })),
    writeFile(file.png, result.shot.png),
    writeFile(file.jpeg, result.shot.jpeg),
  ]);
};

/**
 * 同じ鍵の撮影があればそれを使い、無ければ撮る。撮れた結果は次の実行のために書き出す
 * （撮れなかった結果は一時的なことがあるので残さない）。使った撮影だけを書き出すので、古い撮影は次のキャッシュに残らない。
 */
export const captureWithStore = async (
  store: ShotStore,
  key: string,
  capture: () => Promise<CaptureResult>,
): Promise<{ result: CaptureResult; reused: boolean }> => {
  if (!KEY_PATTERN.test(key)) throw new Error(`撮影の鍵の形が違う: ${key}`);
  const cached = isNil(store.inputDir) ? null : await load(store.inputDir, key);
  const result = cached ?? (await capture());
  if (!isNil(store.outputDir)) await save(store.outputDir, key, result);
  return { result, reused: !isNil(cached) };
};

export type { ShotStore };
