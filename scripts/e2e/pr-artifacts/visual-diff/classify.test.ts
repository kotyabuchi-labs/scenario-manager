import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';

import { classifyCaptures } from './classify';
import { DEFAULT_VIEWPORT } from './resolveViewport';

/** 塗りつぶした PNG を作る。`marks` の座標だけ黒にする。 */
const png = (
  width: number,
  height: number,
  marks: ReadonlyArray<[number, number]> = [],
) => {
  const image = new PNG({ width, height });
  image.data.fill(255);
  for (const [x, y] of marks) {
    const offset = (y * width + x) * 4;
    image.data[offset] = 0;
    image.data[offset + 1] = 0;
    image.data[offset + 2] = 0;
  }
  return PNG.sync.write(image);
};

describe('classifyCaptures', () => {
  const story = {
    id: 'pages-home--default',
    title: 'Pages/Home/トップ',
    name: '既定',
    importPath: './x.stories.tsx',
    type: 'story',
  };
  const viewport = { width: 100, height: 100, label: '小' };
  const shot = (marks: ReadonlyArray<[number, number]> = []) => ({
    viewport,
    png: png(100, 100, marks),
    jpeg: Buffer.from('jpeg'),
  });
  const captured = (marks: ReadonlyArray<[number, number]> = []) => ({
    status: 'captured' as const,
    shot: shot(marks),
  });
  const many = Array.from({ length: 30 }, (_, i): [number, number] => [i, 0]);

  it('両方で同じ画像なら差なし（報告に載せない）', () => {
    expect(classifyCaptures(story, captured(), captured())).toBeNull();
  });

  it('画像が違えば、両方の画像を付けて変化にする', () => {
    expect(classifyCaptures(story, captured(), captured(many))).toMatchObject({
      status: 'changed',
      width: 100,
      height: 100,
      regions: [{ x: 0, y: 0, width: 32, height: 16 }],
      baseImage: 'data:image/jpeg;base64,anBlZw==',
      headImage: 'data:image/jpeg;base64,anBlZw==',
    });
  });

  it('比較元に無ければ追加、head に無ければ削除', () => {
    const added = classifyCaptures(story, null, captured());
    expect(added).toMatchObject({ status: 'added', width: 100, height: 100 });
    expect(added).not.toHaveProperty('baseImage');
    const removed = classifyCaptures(story, captured(), null);
    expect(removed).toMatchObject({ status: 'removed' });
    expect(removed).not.toHaveProperty('headImage');
  });

  it('どちらかで撮れなければ、理由に側を添えて撮れなかったにする', () => {
    const failed = {
      status: 'failed' as const,
      reason: '描画でエラーになった',
      viewport: null,
    };

    expect(classifyCaptures(story, captured(), failed)).toMatchObject({
      status: 'failed',
      reason: 'head: 描画でエラーになった',
      viewport,
    });
  });

  it('比較元で撮れなければ「比較元:」を添え、画面の大きさは撮れた側から取る', () => {
    const failed = {
      status: 'failed' as const,
      reason: '時間切れ',
      viewport: null,
    };

    expect(classifyCaptures(story, failed, captured())).toMatchObject({
      status: 'failed',
      reason: '比較元: 時間切れ',
      viewport,
    });
  });

  it('どちらからも画面の大きさが取れなければ既定の大きさにする', () => {
    const failed = {
      status: 'failed' as const,
      reason: '時間切れ',
      viewport: null,
    };

    expect(classifyCaptures(story, failed, null)).toMatchObject({
      status: 'failed',
      viewport: DEFAULT_VIEWPORT,
    });
  });

  it('両方とも無ければ載せない', () => {
    expect(classifyCaptures(story, null, null)).toBeNull();
  });
});
