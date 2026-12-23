import { expect, it } from 'vitest';

import { ciShardIdSchema } from './ciPartitionSchema';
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
  expect(afterPlanner).toHaveLength(5);
  for (const job of afterPlanner)
    expect(job).toMatch(
      /^ {4}if: \$\{\{ !cancelled\(\) && needs\.planner\.result == 'success'/mu,
    );
});

it('全shardをplannerの空判定で起動し、同attemptの成果物をgateに結ぶ', () => {
  const blocks = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const aggregate = blocks.find((block) => block.startsWith('e2e-aggregate:'));
  expect(aggregate).toBeDefined();
  for (const id of ciShardIdSchema.options) {
    const job = blocks.find((block) =>
      block.startsWith(`e2e-${id}:
`),
    );
    const output = id.replaceAll('-', '_');
    expect(job).toContain(`needs.planner.outputs.${output} == 'true'`);
    expect(job).toContain(`pnpm e2e:ci shard ${id}`);
    expect(job).toContain(`test-results/ci/${id}/receipt.json`);
    expect(aggregate).toContain(`needs.e2e-${id}.result == 'success'`);
    expect(aggregate).toContain(
      `CI_${output.toUpperCase()}_RESULT: ${'${{'} needs.e2e-${id}.result }}`,
    );
    expect(aggregate).toContain(`path: test-results/ci/${id}`);
  }
});

it('Supabaseを使うshardは、起動の前にイメージを取っておく', () => {
  const blocks = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const users = blocks.filter((block) => /[&*]verify-supabase$/mu.test(block));
  expect(users).toHaveLength(4);
  for (const block of users) {
    const pulled = block.search(/[&*]pull-supabase-images$/mu);
    expect(pulled).toBeGreaterThan(block.search(/[&*]verify-supabase$/mu));
    expect(pulled).toBeLessThan(block.indexOf('pnpm e2e:ci shard'));
  }
});
