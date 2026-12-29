import { describe, expect, it } from 'vitest';

import { createCiPartitionManifest } from './ciPartition';
import { aggregateCiPartition } from './ciPartitionAggregate';
import { ciShardIdSchema } from './ciPartitionSchema';
import { mergeQueueFixture } from './fixtures/ciPartition';
import {
  ciPartitionArtifactsFixture,
  ciPartitionSkippedSharedSeedFixture,
  integrationOwnersFixture,
  isolatedOwnersFixture,
  storybookOwnersFixture,
} from './fixtures/ciPartitionArtifacts';
import { verificationReportSchema } from './verificationSchema';

describe('CIの分割結果の集約', () => {
  it('別の検証IDと作業rootを持つ両shardの証拠を照合する', () => {
    const input = ciPartitionArtifactsFixture();
    expect(aggregateCiPartition(input)).toMatchObject({
      status: 'passed',
      workflow: input.workflow,
      effectivePlanDigest: input.manifest.effectivePlanDigest,
      integrationLegacyExecuted: false,
      shards: [
        { id: 'storybook', verificationId: '111111111111', business: 1 },
        {
          id: 'shared-seed-desktop',
          verificationId: '222222222222',
          business: 8,
        },
        {
          id: 'shared-seed-mobile',
          verificationId: '333333333333',
          business: 7,
        },
      ],
    });
  });

  it.each([
    'failure',
    'skipped',
  ] as const)('必須jobの結果が%sなら集約しない', (status) => {
    const input = ciPartitionArtifactsFixture();
    input.jobResults['shared-seed-desktop'] = status;
    expect(() => aggregateCiPartition(input)).toThrow(/必須job/u);
  });

  it('PRで共有 seed E2E が空ならjobのskipを受け入れ、実行したshardだけを照合する', () => {
    const input = ciPartitionSkippedSharedSeedFixture();
    expect(aggregateCiPartition(input)).toMatchObject({
      status: 'passed',
      shards: [{ id: 'storybook', verificationId: '111111111111' }],
      skippedShards: [
        'integration',
        'integration-2',
        'integration-3',

        'isolated',
        'isolated-2',
        'storybook-2',
        'shared-seed-desktop',
        'shared-seed-mobile',
      ],
    });
  });

  it('developのキューは全shardのskipだけを受け入れ、1つでも動いていれば拒否する', () => {
    const input = mergeQueueFixture();
    const { manifest } = createCiPartitionManifest(input);
    const run = {
      ...input,
      manifest,
      jobResults: {
        planner: 'success',
        integration: 'skipped',
        'integration-2': 'skipped',
        'integration-3': 'skipped',

        isolated: 'skipped',
        'isolated-2': 'skipped',
        storybook: 'skipped',
        'storybook-2': 'skipped',
        'shared-seed-desktop': 'skipped',
        'shared-seed-mobile': 'skipped',
      },
      shards: {},
    };
    expect(aggregateCiPartition(run)).toMatchObject({
      status: 'passed',
      shards: [],
      skippedShards: ciShardIdSchema.options,
    });
    expect(() =>
      aggregateCiPartition({
        ...run,
        jobResults: { ...run.jobResults, storybook: 'success' },
      }),
    ).toThrow(/必須job/u);
  });

  it.each([
    'success',
    'failure',
    'cancelled',
  ] as const)('空の共有 seed E2E のjob結果が%sなら集約しない', (status) => {
    const input = ciPartitionSkippedSharedSeedFixture();
    input.jobResults['shared-seed-desktop'] = status;
    expect(() => aggregateCiPartition(input)).toThrow(/必須job/u);
  });

  it('空の共有 seed E2E に実行artifactがあれば拒否する', () => {
    const input = ciPartitionSkippedSharedSeedFixture();
    const run = ciPartitionArtifactsFixture();
    expect(() =>
      aggregateCiPartition({
        ...input,
        shards: {
          ...input.shards,
          'shared-seed-desktop': run.shards['shared-seed-desktop'],
        },
      }),
    ).toThrow(/artifact集合/u);
  });

  it('plannerやrequiredのskipは空のshardが無くても成功にしない', () => {
    const input = ciPartitionSkippedSharedSeedFixture();
    input.jobResults.storybook = 'skipped';
    expect(() => aggregateCiPartition(input)).toThrow(/必須job/u);
    input.jobResults.storybook = 'success';
    input.jobResults.planner = 'skipped';
    expect(() => aggregateCiPartition(input)).toThrow(/必須job/u);
  });

  it('片方の実行artifact欠落を拒否する', () => {
    const input = ciPartitionArtifactsFixture();
    expect(() =>
      aggregateCiPartition({
        ...input,
        shards: { storybook: input.shards.storybook },
      }),
    ).toThrow(/artifact集合/u);
  });

  it.each([
    'attempt',
    'policy',
  ] as const)('現在のworkflowと異なる%sを拒否する', (field) => {
    const input = ciPartitionArtifactsFixture();
    if (field === 'attempt') input.workflow.attempt++;
    else input.eventPolicy.repository = 'example/other';
    expect(() => aggregateCiPartition(input)).toThrow(
      /workflow attemptまたはイベント/u,
    );
  });

  it.each([
    'manifest',
    'collection',
    'full-plan',
    'verification-id',
  ] as const)('片方だけ異なる%s由来を拒否する', (field) => {
    const input = ciPartitionArtifactsFixture();
    const envelope = input.shards['shared-seed-desktop'].envelope;
    if (field === 'manifest') envelope.manifestDigest = '9'.repeat(64);
    else if (field === 'collection')
      envelope.fullCollectionDigest = '9'.repeat(64);
    else if (field === 'full-plan') envelope.fullPlanDigest = '9'.repeat(64);
    else
      envelope.verificationId = input.shards.storybook.envelope.verificationId;
    expect(() => aggregateCiPartition(input)).toThrow(
      /由来またはverification ID/u,
    );
  });

  it('分割実行側のsnapshot由来が一致しなければ拒否する', () => {
    const input = ciPartitionArtifactsFixture();
    const selection = input.shards.storybook.verification.receipt.selection;
    if (selection === null) throw new Error('fixture不足');
    selection.snapshotDigest = '9'.repeat(64);
    expect(() => aggregateCiPartition(input)).toThrow(
      /固定入力、または選択由来/u,
    );
  });

  it('共有 seed 側の必須業務登録が欠けた計画を拒否する', () => {
    const input = ciPartitionArtifactsFixture();
    const artifacts = input.shards['shared-seed-desktop'].verification;
    artifacts.plan.requirements.splice(0, 1);
    expect(() => aggregateCiPartition(input)).toThrow(/計画/u);
  });

  it('成功の要約が残っていてもapp smoke のskipは再検査で拒否する', () => {
    const input = ciPartitionArtifactsFixture();
    const stage =
      input.shards['shared-seed-desktop'].verification.receipt.execution
        ?.stages[0];
    if (stage === undefined) throw new Error('fixture不足');
    const report = verificationReportSchema.parse(stage.report);
    const smoke = report.tests.find(({ file }) => file === 'e2e/smoke.spec.ts');
    if (smoke === undefined) throw new Error('fixture不足');
    smoke.outcome = 'skipped';
    smoke.results = [
      { retry: 0, status: 'skipped', errorCount: 0, annotations: [] },
    ];
    stage.report = report;
    expect(() => aggregateCiPartition(input)).toThrow(/runner結果/u);
  });

  it('共有 seed E2E のpartial-passedと未回収資源を成功にしない', () => {
    const input = ciPartitionArtifactsFixture();
    const execution =
      input.shards['shared-seed-desktop'].verification.receipt.execution;
    const run = execution?.runs[0];
    const cleanup = execution?.stages[0]?.cleanup;
    if (run === undefined || cleanup === undefined || cleanup === null)
      throw new Error('fixture不足');
    run.status = 'partial-passed';
    expect(() => aggregateCiPartition(input)).toThrow(/runner実行記録/u);
    run.status = 'passed';
    cleanup.status = 'incomplete';
    cleanup.remaining.volumes.push({
      name: 'fixture-leftover',
      projectLabel: 'fixture',
      createdAt: cleanup.at,
    });
    expect(() => aggregateCiPartition(input)).toThrow(/cleanup/u);
  });
});

describe('独立したIntegrationの証跡', () => {
  it('3台から361件を重複なしで再構築する', () => {
    const input = integrationOwnersFixture();
    const result = aggregateCiPartition(input);
    expect(result.shards.map((row) => row.business)).toEqual([121, 120, 120]);
    const keys = input.manifest.shards.flatMap((row) => row.requiredKeys);
    expect(keys.sort()).toEqual(
      input.fullPlan.requirements.map((row) => row.key).sort(),
    );
    expect(new Set(keys).size).toBe(361);
  });
  it.each([
    ['missing', /artifact集合/u],
    ['skip', /必須job/u],
    ['extra', /artifact集合/u],
    ['owner', /由来またはverification ID/u],
    ['plan', /検証artifactの完了状態/u],
    ['duplicate', /由来またはverification ID/u],
    ['attempt', /由来またはverification ID/u],
    ['key', /manifestが全件計画/u],
  ] as const)('%s の不一致を拒否する', (fault, reason) => {
    const input = integrationOwnersFixture();
    const second = input.shards['integration-2'];
    const third = input.shards['integration-3'];
    switch (fault) {
      case 'missing':
        Reflect.deleteProperty(input.shards, 'integration-3');
        break;
      case 'skip':
        input.jobResults['integration-2'] = 'skipped';
        break;
      case 'extra':
        Object.assign(input.shards, { isolated: third });
        break;
      case 'owner':
        third.envelope = second.envelope;
        break;
      case 'plan':
        third.verification.plan = second.verification.plan;
        break;
      case 'duplicate':
        input.shards['integration-3'] = JSON.parse(
          JSON.stringify(third).replaceAll(
            third.envelope.verificationId,
            second.envelope.verificationId,
          ),
        );
        break;
      case 'attempt':
        third.envelope.workflow.attempt++;
        break;
      case 'key':
        input.manifest.shards[1].requiredKeys.pop();
        break;
    }
    expect(() => aggregateCiPartition(input)).toThrow(reason);
  });
});

it('Isolatedの2台で両projectの全登録を同居させ、別ownerの証跡や欠落を拒否する', () => {
  const input = isolatedOwnersFixture();
  expect(aggregateCiPartition(input).shards.map((row) => row.business)).toEqual(
    [40, 40],
  );
  const files = new Set<string>();
  for (const shard of Object.values(input.shards)) {
    const rows = shard.verification.plan.requirements;
    for (const file of new Set(rows.map((row) => row.test.file))) {
      expect(files.has(file)).toBe(false);
      files.add(file);
      expect(
        new Set(
          rows
            .filter((row) => row.test.file === file)
            .map((row) => row.test.project),
        ),
      ).toEqual(new Set(['chromium', 'mobile-chrome']));
    }
  }
  expect(files.size).toBe(10);
  expect(() =>
    aggregateCiPartition({
      ...input,
      shards: { isolated: input.shards.isolated },
    }),
  ).toThrow(/artifact集合/u);
  input.shards['isolated-2'].envelope = input.shards.isolated.envelope;
  expect(() => aggregateCiPartition(input)).toThrow(/由来/u);
});

it('Storybookは2台の成功証跡が揃い、同じファイルが両方にない場合にのみ通す', () => {
  const input = storybookOwnersFixture();
  const result = aggregateCiPartition(input);
  expect(result.shards.map(({ id, business }) => [id, business])).toEqual([
    ['storybook', 72],
    ['storybook-2', 72],
  ]);
  const files = new Set(
    input.shards.storybook.verification.plan.requirements.map(
      (row) => row.test.file,
    ),
  );
  expect(
    input.shards['storybook-2'].verification.plan.requirements.some((row) =>
      files.has(row.test.file),
    ),
  ).toBe(false);
  expect(() =>
    aggregateCiPartition({
      ...input,
      shards: { storybook: input.shards.storybook },
    }),
  ).toThrow(/artifact集合/u);
  input.shards['storybook-2'].envelope = input.shards.storybook.envelope;
  expect(() => aggregateCiPartition(input)).toThrow(/由来/u);
});
