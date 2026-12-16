import { describe, expect, it, vi } from 'vitest';

import { artifactTypeFor, publishArtifact } from './publish';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

const pullJson = (state: string, sha: string) =>
  JSON.stringify({ state, head: { sha } });

/** PR の読み取りには決まった JSON を返し、PUT は空で成功する gh。 */
const fakeGh = (state: string, sha: string) =>
  vi.fn(async (args: readonly string[]) =>
    args.includes('PUT') ? '' : pullJson(state, sha),
  );

const base = {
  repo: 'owner/repo',
  pull: 12,
  name: 'Visual Diff',
  file: '/tmp/out/report.html',
};

describe('artifactTypeFor', () => {
  it('HTML は embedded_html、Markdown は generic になる', () => {
    expect(artifactTypeFor('a/report.html')).toBe('embedded_html');
    expect(artifactTypeFor('a/notes.md')).toBe('generic');
  });

  it('それ以外の拡張子は受け付けない', () => {
    expect(artifactTypeFor('a/image.png')).toBeNull();
  });
});

describe('publishArtifact', () => {
  it('head が生成時と同じなら、名前を URL エンコードして PUT する', async () => {
    const gh = fakeGh('open', HEAD);

    const result = await publishArtifact({ ...base, commit: HEAD, gh });

    expect(result).toEqual({ status: 'published', commit: HEAD });
    expect(gh).toHaveBeenLastCalledWith([
      'api',
      '--method',
      'PUT',
      'repos/owner/repo/pulls/12/artifacts/Visual%20Diff',
      '-f',
      'type=embedded_html',
      '-f',
      `commit_oid=${HEAD}`,
      '-F',
      'body=@/tmp/out/report.html',
    ]);
  });

  it('commit を省くと、今の head に付ける', async () => {
    const gh = fakeGh('open', HEAD);

    const result = await publishArtifact({ ...base, gh });

    expect(result).toEqual({ status: 'published', commit: HEAD });
  });

  it('生成した後に head が進んでいたら公開しない', async () => {
    const gh = fakeGh('open', OTHER);

    const result = await publishArtifact({ ...base, commit: HEAD, gh });

    expect(result).toEqual({
      status: 'skipped',
      reason: `PR の head が ${OTHER.slice(0, 7)} に進んだため公開しない（生成は ${HEAD.slice(0, 7)}）`,
    });
    expect(gh).toHaveBeenCalledTimes(1);
  });

  it('PR が閉じていたら公開しない', async () => {
    const gh = fakeGh('closed', HEAD);

    const result = await publishArtifact({ ...base, commit: HEAD, gh });

    expect(result).toEqual({
      status: 'skipped',
      reason: 'PR が閉じているため公開しない',
    });
    expect(gh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['名前が空の', { name: ' ' }],
    ['名前が .. の', { name: '..' }],
    ['リポジトリに .. を含む', { repo: 'owner/..' }],
    ['リポジトリの形が違う', { repo: 'owner/repo/extra' }],
    ['PR 番号が正でない', { pull: 0 }],
    ['commit が 40 桁の16進でない', { commit: 'abc' }],
    ['拡張子が対応していない', { file: '/tmp/x.png' }],
  ])('%s場合は gh を呼ばずに失敗する', async (_label, override) => {
    const gh = fakeGh('open', HEAD);

    const result = await publishArtifact({ ...base, gh, ...override });

    expect(result.status).toBe('invalid');
    expect(gh).not.toHaveBeenCalled();
  });

  it('PR の応答が想定と違う形なら例外にして公開しない', async () => {
    const gh = vi.fn(async () => JSON.stringify({ state: 'open' }));

    await expect(
      publishArtifact({ ...base, commit: HEAD, gh }),
    ).rejects.toThrow();
    expect(gh).toHaveBeenCalledTimes(1);
  });
});
