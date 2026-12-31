import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const HEAD_SHA = 'a'.repeat(40);

/** ワークフローの公開の step の `run` を取り出す。書き込みの権限を持つので、PR のコードを読まずに YAML に直接書いている。 */
const readPublishScript = () => {
  const workflow = readFileSync(
    join(process.cwd(), '.github/workflows/pr-visual-diff.yml'),
    'utf8',
  );
  const block = /id: publish\n[\s\S]*? {8}run: \|\n((?: {10}.*\n|\n)+)/.exec(
    workflow,
  )?.[1];
  if (block === undefined) throw new Error('公開の step が見つからない');
  return block.replace(/^ {10}/gm, '');
};

/** GitHub の代わり。PR の状態と載っている artifact を返し、書き込みを記録する。 */
const FAKE_GH = `#!/usr/bin/env bash
method=GET; jq_filter=; url=
while [ $# -gt 0 ]; do
  case "$1" in
    --method) method="$2"; shift 2 ;;
    --jq) jq_filter="$2"; shift 2 ;;
    -f|-F) shift 2 ;;
    -*|api) shift ;;
    *) url="$1"; shift ;;
  esac
done
if [ "$method" = GET ]; then
  case "$url" in
    */artifacts*) jq -r "$jq_filter" "$FAKE_DIR/artifacts.json" ;;
    *) jq -r "$jq_filter" "$FAKE_DIR/pull.json" ;;
  esac
else
  echo "$method \${url##*/}" >> "$FAKE_DIR/writes.txt"
fi
`;

// bash と jq で動くワークフローなので、CI と同じ Linux（と macOS）で確かめる
describe.skipIf(process.platform === 'win32')('Visual Diff の公開', () => {
  let dir = '';

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'visual-diff-publish-'));
    mkdirSync(join(dir, 'bin'));
    mkdirSync(join(dir, 'visual-diff'));
    writeFileSync(join(dir, 'bin/gh'), FAKE_GH, { mode: 0o755 });
    writeFileSync(join(dir, 'writes.txt'), '');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const publish = (options: {
    action: 'publish' | 'delete';
    reports?: number;
    existing: { name: string; login?: string }[];
    head?: string;
  }) => {
    for (let number = 1; number <= (options.reports ?? 0); number += 1)
      writeFileSync(join(dir, `visual-diff/visual-diff-${number}.html`), 'x');
    writeFileSync(
      join(dir, 'pull.json'),
      JSON.stringify({
        state: 'open',
        head: { sha: options.head ?? HEAD_SHA },
      }),
    );
    writeFileSync(
      join(dir, 'artifacts.json'),
      JSON.stringify(
        options.existing.map(({ name, login = 'github-actions[bot]' }) => ({
          name,
          creator: { login },
        })),
      ),
    );
    execFileSync('bash', ['-e', '-c', readPublishScript()], {
      cwd: dir,
      stdio: 'pipe',
      env: {
        ...process.env,
        PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH ?? ''}`,
        FAKE_DIR: dir,
        GITHUB_OUTPUT: join(dir, 'output.txt'),
        REPO: 'owner/repo',
        PR_NUMBER: '1',
        HEAD_SHA,
        ACTION: options.action,
      },
    });
    return readFileSync(join(dir, 'writes.txt'), 'utf8')
      .split('\n')
      .filter((line) => line !== '');
  };

  it('分けたレポートを、1件目は「Visual Diff」、続きは番号付きの名前で載せる', () => {
    expect(publish({ action: 'publish', reports: 3, existing: [] })).toEqual([
      'PUT Visual%20Diff',
      'PUT Visual%20Diff%202',
      'PUT Visual%20Diff%203',
    ]);
  });

  it('前より数が減ったら、余った続きだけを消す', () => {
    expect(
      publish({
        action: 'publish',
        reports: 2,
        existing: [
          { name: 'Visual Diff' },
          { name: 'Visual Diff 2' },
          { name: 'Visual Diff 3' },
          { name: 'Visual Diff 10' },
        ],
      }),
    ).toEqual([
      'PUT Visual%20Diff',
      'PUT Visual%20Diff%202',
      'DELETE Visual%20Diff%203',
      'DELETE Visual%20Diff%2010',
    ]);
  });

  it('画面に関わる変更が無くなったら、載せていたものをすべて消す', () => {
    expect(
      publish({
        action: 'delete',
        existing: [{ name: 'Visual Diff' }, { name: 'Visual Diff 2' }],
      }),
    ).toEqual(['DELETE Visual%20Diff', 'DELETE Visual%20Diff%202']);
  });

  it('ほかの artifact と、ほかの人が載せたものは消さない', () => {
    expect(
      publish({
        action: 'delete',
        existing: [
          { name: 'Architecture' },
          { name: 'Visual Diff 案' },
          { name: 'Visual Diff 2', login: 'someone' },
        ],
      }),
    ).toEqual([]);
  });

  it('撮っている間に push が進んでいたら、何も書き込まない', () => {
    expect(
      publish({
        action: 'publish',
        reports: 1,
        existing: [{ name: 'Visual Diff 2' }],
        head: 'b'.repeat(40),
      }),
    ).toEqual([]);
  });
});
