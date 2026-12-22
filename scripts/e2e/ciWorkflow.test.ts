import { expect, it } from 'vitest';

import { QUALITY_CHECK_NAMES } from './qualityChecks';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(
  join(process.cwd(), '.github/workflows/test.yml'),
  'utf8',
);

it('CIのquality jobは固定の品質検査をすべて1回ずつ流す', () => {
  // 検査を足したのにCIで流さないまま最終ゲートを通すことを防ぐ。
  const matrices = [...workflow.matchAll(/^ {8}check: \[(.*)\]$/gmu)].map(
    ([, list]) =>
      (list ?? '').split(',').map((item) => item.trim().replace(/^'|'$/gu, '')),
  );
  expect(matrices).toEqual([[...QUALITY_CHECK_NAMES]]);
  expect(workflow.match(/qualityCheckCli\.ts/gu)).toHaveLength(1);
});

it('plannerの後続jobは、reuseがskipされても既定のsuccess()で飛ばされない', () => {
  // reuseはmerge_group以外でskipされ、既定のsuccess()は祖先のskipで後続を飛ばす。
  const jobs = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const afterPlanner = jobs.filter((job) => /^ {4}needs: planner$/mu.test(job));
  expect(afterPlanner).toHaveLength(2);
  for (const job of afterPlanner)
    expect(job).toMatch(
      /^ {4}if: \$\{\{ !cancelled\(\) && needs\.planner\.result == 'success'/mu,
    );
});

it('再利用候補でないtreeや成功runが無い場合にsetupと判定を流さない', () => {
  const [reuse] = workflow.split(/^ {2}planner:$/mu);
  expect(reuse).toBeDefined();
  expect(reuse).toMatch(/HEAD\^2\^\{tree\}/u);
  expect(reuse).toMatch(
    /if \[ "\$head_tree" != "\$merged_tree" \]; then[u\s\S]*?exit 0/u,
  );
  expect(reuse).toMatch(
    /if: steps\.pr_run\.outputs\.run_id != ''\n\s+uses: \.\/\.github\/actions\/setup/u,
  );
  expect(reuse).toMatch(
    /name: Decide whether to reuse the PR run\n\s+if: steps\.pr_run\.outputs\.run_id != ''/u,
  );
  expect(reuse).toMatch(
    /reuse: \$\{\{ steps\.decide\.outputs\.reuse == 'true' \}\}/u,
  );
});
