import { expect, it } from 'vitest';
import { z } from 'zod';

import { ciShardIdSchema } from './ciPartitionSchema';
import { QUALITY_CHECK_NAMES, unitShardChecks } from './qualityChecks';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(
  join(process.cwd(), '.github/workflows/test.yml'),
  'utf8',
);

it('CIのquality jobは固定の品質検査をすべて1回ずつ流し、キューだけunit testを除く', () => {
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
  expect(condition).toBe("github.event_name == 'merge_group'");
  expect(checks(queue)).toEqual(
    QUALITY_CHECK_NAMES.filter((check) => check !== 'test:unit'),
  );
  expect(checks(all)).toEqual(
    QUALITY_CHECK_NAMES.flatMap((check) =>
      check === 'test:unit' ? Object.keys(unitShardChecks) : [check],
    ),
  );
  expect(Object.values(unitShardChecks)).toEqual(['1/2', '2/2']);
  expect(workflow.match(/qualityCheckCli\.ts/gu)).toHaveLength(1);
});

it('本番と同じ型検査をplannerと並行して流し、通るまで後ろのテストを始めない', () => {
  const jobs = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const jobOf = (id: string) =>
    jobs.find((job) => job.startsWith(`${id}:\n`)) ?? '';
  expect(jobOf('typecheck-build')).toMatch(
    /^ {6}- run: pnpm typecheck:build$/mu,
  );
  // 条件で飛ばしたり、先行のjobを待ったりしない。
  for (const id of ['planner', 'typecheck-build'])
    expect(jobOf(id)).not.toMatch(/^ {4}(?:needs|if):/mu);
  for (const id of ['quality', 'fixtures'])
    expect(jobOf(id)).toMatch(/^ {4}needs: typecheck-build$/mu);
  for (const id of ciShardIdSchema.options)
    expect(jobOf(`e2e-${id}`)).toMatch(
      /^ {4}needs: \[planner, typecheck-build\]$/mu,
    );
  expect(jobOf('e2e-aggregate')).toMatch(
    /^ {4}needs: \[planner, typecheck-build, quality, fixtures, /mu,
  );
  expect(workflow).toContain(
    `CI_TYPECHECK_BUILD_RESULT: ${'${{'} needs.typecheck-build.result }}`,
  );
});

it('fixturesを飛ばすのは、キューだけにする', () => {
  const [, fixtures] = workflow.split(/^ {2}fixtures:$/mu);
  expect(fixtures).toMatch(/^ {4}if: github\.event_name != 'merge_group'$/mu);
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
    expect(job).toContain(`if: needs.planner.outputs.${output} == 'true'\n`);
    expect(job).toContain(`pnpm e2e:ci shard ${id}`);
    expect(job).toContain(`test-results/ci/${id}/receipt.json`);
    expect(aggregate).toContain(`needs.e2e-${id}.result == 'success'`);
    expect(aggregate).toContain(
      `CI_${output.toUpperCase()}_RESULT: ${'${{'} needs.e2e-${id}.result }}`,
    );
    expect(aggregate).toContain(`path: test-results/ci/${id}`);
  }
});

it('専用Supabaseを使うjobは、準備の前にイメージの先取りを裏で始める', () => {
  // 後の手順で始めると、起動のときに取得を待つ。裏で動かせば、先取りの失敗ではjobが落ちず、CLIが取り直す。
  const jobs = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const usesSupabase = jobs.filter((job) => job.includes('setup-supabase\n'));
  expect(usesSupabase).toHaveLength(7);
  for (const job of usesSupabase)
    expect(job).toMatch(
      /^ {6}- \*checkout\n(?: {6}#.*\n)* {6}- [*&]prefetch-images$/mu,
    );
  expect(
    workflow.match(/^ {8}run: .*prefetch-supabase-images\.sh .*$/gmu),
  ).toEqual([
    '        run: nohup bash scripts/ci/prefetch-supabase-images.sh > "$RUNNER_TEMP/supabase-images.log" 2>&1 &',
  ]);
});

it('各ownerの成功証跡をgateに転送する', () => {
  const jobs = workflow.split(/^ {2}(?=[a-z0-9-]+:$)/mu);
  const aggregate = jobs.find((job) => job.startsWith('e2e-aggregate:'));
  for (const id of ciShardIdSchema.options) {
    const job = jobs.find((block) => block.startsWith(`e2e-${id}:\n`));
    expect(job).toMatch(
      new RegExp(
        `uses: actions/upload-artifact@.+\n        with:\n          name: e2e-${id}-`,
        'u',
      ),
    );
    expect(aggregate).toMatch(
      new RegExp(
        `uses: actions/download-artifact@.+\n        with:\n          name: e2e-${id}-`,
        'u',
      ),
    );
  }
});

it('外部のActionは、版をコメントに書いたコミットのSHAで固定する', () => {
  // タグやブランチの指定は、あとから別の中身に付け替えられる。更新はDependabotのPRで受け取る。
  const files = ['.github/workflows', '.github/actions'].flatMap((directory) =>
    readdirSync(join(process.cwd(), directory), {
      recursive: true,
      encoding: 'utf8',
    })
      .filter((name) => /\.ya?ml$/u.test(name))
      .map((name) => join(directory, name)),
  );
  const uses = files.flatMap((file) =>
    readFileSync(join(process.cwd(), file), 'utf8')
      .split('\n')
      .filter((line) => /^\s*(?:- )?uses:\s/u.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  const external = uses.filter((line) => !/uses: \.\//u.test(line));
  expect(external).not.toEqual([]);
  expect(
    external.filter((line) => !/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/u.test(line)),
    'タグは別の中身に付け替えられるので、コミットのSHAと「# v1.2.3」の形のコメントで指定してください。',
  ).toEqual([]);
});

it('Claude の Action を使うワークフローでは、checkout の認証を残さない', () => {
  // 残すと、Claude の push が GITHUB_TOKEN で行われる。その push では PR の CI が動かず、トークンも Claude から読める。
  const directory = join(process.cwd(), '.github/workflows');
  const sources = readdirSync(directory)
    .map((name) => ({
      name,
      text: readFileSync(join(directory, name), 'utf8'),
    }))
    .filter(({ text }) =>
      text.includes('uses: anthropics/claude-code-action@'),
    );
  expect(sources).not.toEqual([]);
  expect(
    sources.flatMap(({ name, text }) =>
      text
        .split(/^(?= {6}- )/mu)
        .filter((step) => step.includes('uses: actions/checkout@'))
        .filter((step) => !step.includes('persist-credentials: false'))
        .map((step) => `${name}: ${step.trim()}`),
    ),
    'checkout に「persist-credentials: false」を付けてください。残すと、Claude の push で CI が動かなくなります。',
  ).toEqual([]);
});
