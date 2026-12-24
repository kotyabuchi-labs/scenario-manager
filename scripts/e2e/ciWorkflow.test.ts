import { expect, it } from 'vitest';
import { z } from 'zod';

import { ciShardIdSchema } from './ciPartitionSchema';
import { QUALITY_CHECK_NAMES } from './qualityChecks';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(
  join(process.cwd(), '.github/workflows/test.yml'),
  'utf8',
);

const DEVELOP_QUEUE =
  "github.event_name == 'merge_group' && github.event.merge_group.base_ref == 'refs/heads/develop'";

it('CIのquality jobは固定の品質検査をすべて1回ずつ流し、developのキューだけlintと型に絞る', () => {
  // 検査を足したのにCIで流さないまま最終ゲートを通すことを防ぐ。
  // 短い検査は1つのjobに空白区切りでまとめる。
  const matrices = [
    ...workflow.matchAll(
      /^ {8}checks: \$\{\{ fromJSON\((.*) && '(\[.*\])' \|\| '(\[.*\])'\) \}\}$/gmu,
    ),
  ];
  expect(matrices).toHaveLength(1);
  const [[, condition, queue = '', all = ''] = []] = matrices;
  const checks = (list: string) =>
    z
      .array(z.string())
      .parse(JSON.parse(list))
      .flatMap((item) => item.split(' '));
  expect(condition).toBe(DEVELOP_QUEUE);
  expect(checks(queue)).toEqual(['check:ci', 'typecheck']);
  expect(checks(all)).toEqual([...QUALITY_CHECK_NAMES]);
  expect(workflow.match(/qualityCheckCli\.ts/gu)).toHaveLength(1);
});

it('全件の再利用を調べるのはmainのキューだけにする', () => {
  expect(workflow).toContain(
    "    if: github.event_name == 'merge_group' && github.event.merge_group.base_ref == 'refs/heads/main'\n",
  );
});

it('fixturesを飛ばすのは、再利用できるときとdevelopのキューだけにする', () => {
  const [, fixtures] = workflow.split(/^ {2}fixtures:$/mu);
  expect(fixtures).toContain(
    `if: ${'${{'} !cancelled() && needs.reuse.outputs.reuse != 'true' && !(${DEVELOP_QUEUE}) }}`,
  );
});

it('1つのjobにまとめた品質検査は、前の検査が落ちても残りを流してから失敗にする', () => {
  expect(workflow).toContain(
    'pnpm exec tsx scripts/e2e/qualityCheckCli.ts "$check" || status=1',
  );
  expect(workflow).toMatch(/^ {10}exit "\$status"$/mu);
});

it('新しいpushで止めるのは同じPRの古い実行だけにする', () => {
  // キューの実行を止めるとPRがキューから外れるため、PR以外は実行ごとに別のgroupにする。
  expect(workflow).toContain(
    `group: test-${'${{'} github.event_name == 'pull_request' && github.event.pull_request.number || github.run_id }}`,
  );
  expect(workflow).toContain(
    `cancel-in-progress: ${'${{'} github.event_name == 'pull_request' }}`,
  );
});

it('最終ゲートを飛ばすのは、PRの実行を止めたときだけにする', () => {
  // 止めた実行がゲートのrunnerを待つと、次の実行が始まらない。キューでは飛ばさず、必ず合否を出す。
  const [, aggregate] = workflow.split(/^ {2}e2e-aggregate:$/mu);
  expect(aggregate).toMatch(
    /^ {4}if: \$\{\{ !cancelled\(\) \|\| github\.event_name != 'pull_request' \}\}$/mu,
  );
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
