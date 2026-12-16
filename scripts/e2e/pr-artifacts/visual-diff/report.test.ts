import { describe, expect, it } from 'vitest';

import { buildReport } from './report';

import type { StoryEntry } from './affectedStories';
import type { ReportInput, ReportItem } from './report';

const entry = (id: string, title: string, name: string): StoryEntry => ({
  id,
  title,
  name,
  importPath: './x.stories.tsx',
  type: 'story',
});

const PC = { width: 1920, height: 1080, label: 'PC 1920 × 1080' };
const SP = { width: 390, height: 844, label: 'スマホ 390 × 844' };
const IMAGE = 'data:image/jpeg;base64,AAAA';

const changed = (id: string, name = id): ReportItem => ({
  story: entry(id, 'Pages/Sessions/一覧', name),
  viewport: PC,
  status: 'changed',
  diffRatio: 0.0123,
  baseImage: IMAGE,
  headImage: IMAGE,
});

const input = (overrides: Partial<ReportInput> = {}): ReportInput => ({
  items: [changed('a')],
  unchangedCount: 3,
  skipped: [],
  fullRun: null,
  headSha: 'a'.repeat(40),
  baseSha: 'b'.repeat(40),
  maxBytes: 1_000_000,
  ...overrides,
});

describe('buildReport', () => {
  it('JavaScript を使わない（タブのプレビューでは動かないため）', () => {
    const html = buildReport(input());

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('Story の名前やタイトルをエスケープして埋め込む', () => {
    const html = buildReport(
      input({ items: [changed('x', '<img src=x onerror=alert(1)>')] }),
    );

    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('変化した Story ごとに、カーテン・左右に並べる・重ねるをラジオボタンで切り替えられる', () => {
    const html = buildReport(input());

    for (const label of ['カーテン', '左右に並べる', '重ねる'])
      expect(html).toMatch(
        new RegExp(`<label><input [^>]*type="radio"[^>]*>${label}</label>`),
      );
  });

  it('境目は 2% 刻みのラジオボタンで固定でき、画像の上の帯に乗せると追従する', () => {
    const html = buildReport(input());

    expect(html.match(/name="pos-0"/g)).toHaveLength(51);
    expect(html).toMatch(/id="p0-25" aria-label="比較元 50%" checked/);
    expect(html).toContain('<label class="strip-10" for="p0-10"></label>');
    expect(html).toContain(
      '.cmp:has(.strip-10:hover) .stage{--pos:20%;--mix:0.200}',
    );
    expect(html).toContain(
      '<label class="preset" for="p0-50">比較元だけ</label>',
    );
    expect(html).toContain(
      '<label class="preset" for="p0-0">head だけ</label>',
    );
  });

  it('両方の画像を同じ縦横比の枠に入れて大きさをそろえる', () => {
    const html = buildReport(
      input({ items: [{ ...changed('a'), width: 1920, height: 1200 }] }),
    );

    expect(html.match(/style="aspect-ratio:1920\/1200"/g)).toHaveLength(2);
  });

  it('変わった箇所に番号付きの枠を、画像に対する割合の位置で置く', () => {
    const html = buildReport(
      input({
        items: [
          {
            ...changed('a'),
            width: 200,
            height: 100,
            regions: [
              { x: 20, y: 10, width: 50, height: 25 },
              { x: 100, y: 50, width: 10, height: 10 },
            ],
          },
        ],
      }),
    );

    expect(html).toContain(
      '<span class="pin" style="left:10.000%;top:10.000%;width:25.000%;height:25.000%"><b>1</b></span>',
    );
    expect(html).toContain('<b>2</b>');
    expect(html).toContain('変わった箇所 2 か所');
    expect(html).toContain('id="pins" checked');
  });

  it('画像は1組だけ埋め込む（重ねる表示も同じ画像を CSS で重ねる）', () => {
    const html = buildReport(input());

    expect(html.split(IMAGE).length - 1).toBe(2);
  });

  it('data:image 以外の画像は埋め込まない', () => {
    expect(() =>
      buildReport(
        input({
          items: [{ ...changed('a'), baseImage: 'javascript:alert(1)' }],
        }),
      ),
    ).toThrow('data:image');
  });

  it('切り替えのグループに、どの Story のものかが分かる名前を付ける', () => {
    const html = buildReport(input());

    expect(html).toContain('aria-label="見比べ方（Pages/Sessions/一覧 / a）"');
    expect(html).toContain(
      'aria-label="境目の位置（Pages/Sessions/一覧 / a）"',
    );
    expect(html).toContain('<h2 id="title-0">');
  });

  it('画像に、どちらの版かが分かる alt を付ける', () => {
    const html = buildReport(input());

    expect(html).toContain('alt="Pages/Sessions/一覧 / a（比較元）"');
    expect(html).toContain('alt="Pages/Sessions/一覧 / a（head）"');
  });

  it('PC とスマホで絞り込める', () => {
    const html = buildReport(
      input({ items: [changed('a'), { ...changed('b'), viewport: SP }] }),
    );

    expect(html).toContain('data-device="desktop"');
    expect(html).toContain('data-device="mobile"');
    expect(html).toMatch(/<input [^>]*type="radio" name="device"[^>]*>スマホ/);
  });

  it('本文の上限を超える分は画像を載せず、名前だけを一覧に回す', () => {
    const big = `data:image/jpeg;base64,${'A'.repeat(400)}`;
    const items = ['a', 'b', 'c'].map((id) => ({
      ...changed(id),
      baseImage: big,
      headImage: big,
    }));

    const skeleton = Buffer.byteLength(buildReport(input({ items: [] })));
    const maxBytes = skeleton + 12_000;
    const html = buildReport(input({ items, maxBytes }));

    expect(Buffer.byteLength(html)).toBeLessThanOrEqual(maxBytes);
    expect(html).toContain('載せなかった Story（本文の上限）');
  });

  it('差なしの件数・全件扱いの理由・撮らなかった Story・削除・撮れなかった Story を載せる', () => {
    const html = buildReport(
      input({
        fullRun: 'src/styles/tokens/colors.ts',
        skipped: [entry('s', 'Pages/Home/トップ', 'スマホ')],
        items: [
          { ...changed('r'), status: 'removed', headImage: undefined },
          {
            story: entry('f', 'Pages/Home/トップ', '既定'),
            viewport: PC,
            status: 'failed',
            reason: '描画でエラーになった',
          },
        ],
      }),
    );

    expect(html).toContain('差なし: <b>3</b> 件');
    expect(html).toContain('src/styles/tokens/colors.ts');
    expect(html).toContain('Pages/Home/トップ / スマホ');
    expect(html).toContain('削除');
    expect(html).toContain('描画でエラーになった');
  });

  it('変化が1つも無ければ、その旨だけを書く', () => {
    const html = buildReport(input({ items: [] }));

    expect(html).toContain('見た目が変わった Story はありません');
  });
});
