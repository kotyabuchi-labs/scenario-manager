import { isNil } from 'ramda';

import {
  createCiPartitionManifest,
  digestCiPartitionManifest,
} from '../ciPartition';
import {
  type CiPartitionManifest,
  type CiShardId,
  ciShardEnvelopeSchema,
} from '../ciPartitionSchema';
import { inputFingerprintSchema } from '../fingerprint';
import { verificationTestKey } from '../verificationPlan';
import { digestVerificationPlan } from '../verificationPlanDigest';
import { verificationReceiptSchema } from '../verificationReceiptSchema';
import {
  type VerificationPlan,
  verificationReportSchema,
  verificationStageResultSchema,
} from '../verificationSchema';
import { verifyResults } from '../verifyResults';
import {
  ciPartitionFixture,
  fixtureInputDigest,
  fullRunFixture,
} from './ciPartition';

const shardArtifacts = (
  id: CiShardId,
  manifest: CiPartitionManifest,
  plan: VerificationPlan,
) => {
  const verificationId = {
    storybook: '111111111111',
    'shared-seed-desktop': '222222222222',
    'shared-seed-mobile': '333333333333',
    integration: '444444444444',
    'integration-2': '555555555555',
    'storybook-2': '999999999999',
    'integration-3': '666666666666',
    isolated: '777777777777',
    'isolated-2': '888888888888',
  }[id];
  const selectionDigest = digestVerificationPlan(plan);
  const rows = plan.requirements;
  const stageIds = new Set(
    rows.map(({ profile, test }) =>
      profile === 'app' ? `app-${test.project}` : profile,
    ),
  );
  const stages = [...stageIds].map((stageId) => {
    const matches = ({ profile, test }: (typeof rows)[number]) =>
      (profile === 'app' ? `app-${test.project}` : profile) === stageId;
    const requiredKeys = plan.requirements
      .filter(matches)
      .map(({ key }) => key);
    const context = {
      verificationId,
      stageId,
      selectionDigest,
      inputDigest: fixtureInputDigest,
    };
    const integration = stageId === 'integration';
    const kind =
      stageId === 'isolated'
        ? 'schedule'
        : integration
          ? 'integration'
          : stageId.startsWith('app-')
            ? 'shared-seed'
            : 'storybook';
    const report = verificationReportSchema.parse({
      schemaVersion: 1,
      context,
      profile:
        kind === 'schedule'
          ? 'isolated'
          : integration
            ? 'integration'
            : kind === 'shared-seed'
              ? 'app'
              : 'storybook',
      runner: integration ? 'vitest' : 'playwright',
      version: integration ? '4.1.12' : '1.57.0',
      ...(integration
        ? {
            vitest: {
              unhandledErrorCount: 0,
              modules: [...new Set(rows.map((row) => row.test.file))].map(
                (file) => ({
                  file,
                  project: 'integration',
                  state: 'passed',
                  errorCount: 0,
                  suiteErrorCount: 0,
                }),
              ),
            },
          }
        : {}),
      status: 'passed',
      errorCount: 0,
      reporterErrorCount: 0,
      reporterCompleted: true,
      tests: rows.filter(matches).map(({ test }) => ({
        testId: test.testId,
        ...(integration
          ? {
              vitest: {
                options: {
                  mode: 'run',
                  fails: false,
                  concurrent: false,
                  retry: 0,
                  repeats: 0,
                },
                diagnostic: {
                  retryCount: 0,
                  repeatCount: 0,
                  flaky: false,
                  startTime: 1,
                  duration: 1,
                },
              },
            }
          : {}),
        file: test.file,
        titlePath: test.titlePath,
        line: test.line,
        column: test.column,
        project: test.project,
        repeatEachIndex: test.repeatEachIndex,
        expectedStatus: test.expectedStatus,
        annotations: test.annotations,
        outcome: 'expected',
        results: [
          { retry: 0, status: 'passed', errorCount: 0, annotations: [] },
        ],
      })),
    });
    const total = requiredKeys.length;
    return verificationStageResultSchema.parse({
      context,
      requiredKeys,
      report,
      exitCode: 0,
      signal: null,
      evidence: {
        kind,
        context,
        checkedKeys: requiredKeys,
        result:
          kind === 'shared-seed'
            ? { issues: [], counts: { total }, resultsChecked: true }
            : {
                issues: [],
                counts: {
                  expected: total,
                  tests: total,
                  passed: total,
                  ...(integration || kind === 'schedule'
                    ? { journals: total }
                    : {}),
                },
              },
      },
      cleanup:
        kind !== 'storybook'
          ? {
              at: '2026-11-05T00:00:00Z',
              status: 'complete',
              remaining: { containers: [], networks: [], volumes: [] },
              issues: [],
            }
          : null,
      processCleanup: { exited: true, errorCount: 0 },
    });
  });
  const inputsStart = inputFingerprintSchema.parse({
    schemaVersion: 1,
    algorithm: 'sha256',
    root: `fixture-${id}`,
    rules: 'fixed-input-scope-v1-next16-template-v1',
    files: [],
    digest: fixtureInputDigest,
  });
  const verification = verifyResults({
    plan,
    verificationId,
    selectionDigest,
    stages,
    inputDigestBefore: fixtureInputDigest,
    inputDigestAfter: fixtureInputDigest,
  });
  if (verification.issues.length > 0)
    throw new Error('CI artifact fixtureの結果が不正です。');
  const receipt = verificationReceiptSchema.parse({
    schemaVersion: 1,
    verificationId,
    mode: 'partial',
    status: 'passed',
    phase: 'complete',
    selection: {
      snapshotDigest: manifest.snapshotDigest,
      fullPlanDigest: manifest.fullPlanDigest,
      decisionDigest: manifest.decisionDigest,
    },
    selectionDigest,
    inputDigestBefore: fixtureInputDigest,
    inputDigestAfter: fixtureInputDigest,
    checkpoints: [
      'before-stages',
      ...stages.flatMap(({ context, evidence }) =>
        [
          ...(evidence.kind === 'storybook' ? [] : ['before-environment']),
          'before-tests',
          'after-tests',
          'after-cleanup',
        ].map((phase) => `${context.stageId}:${phase}`),
      ),
    ].map((phase) => ({
      phase,
      digest: fixtureInputDigest,
      changes: { added: [], removed: [], changed: [] },
    })),
    execution: {
      stages,
      runs: stages.map(({ context, evidence }, index) => ({
        stageId: context.stageId,
        status: 'passed',
        runId: evidence.kind !== 'storybook' ? `33333333333${index}` : null,
      })),
    },
    verification,
    failure: null,
    sharedSeedRequested:
      id === 'shared-seed-desktop' || id === 'shared-seed-mobile',
    integrationLegacyExecuted: false,
  });
  const envelope = ciShardEnvelopeSchema.parse({
    schemaVersion: 1,
    shard: id,
    workflow: manifest.workflow,
    verificationId,
    manifestDigest: digestCiPartitionManifest(manifest),
    fullCollectionDigest: manifest.fullCollectionDigest,
    fullPlanDigest: manifest.fullPlanDigest,
  });
  return {
    envelope,
    verification: {
      plan,
      receipt,
      inputsStart,
      inputsEnd: structuredClone(inputsStart),
    },
  };
};

/**
 * 全件の実行で、全app登録も流した分割実行の成果物。
 * shardArtifactsは専用DBのfixture・actorの証拠を作れないので、isolatedの登録を抜いた計画にする。
 */
export const ciPartitionArtifactsFixture = () => {
  const full = fullRunFixture();
  const input = {
    ...full,
    fullPlan: {
      ...full.fullPlan,
      requirements: full.fullPlan.requirements.filter(
        ({ profile }) => profile !== 'isolated',
      ),
    },
  };
  const { manifest, plans } = createCiPartitionManifest(input);
  const storybook = shardArtifacts('storybook', manifest, plans.storybook);
  return {
    ...input,
    manifest,
    jobResults: {
      planner: 'success',
      integration: 'skipped',
      'integration-2': 'skipped',
      'integration-3': 'skipped',

      isolated: 'skipped',
      'isolated-2': 'skipped',
      storybook: 'success',
      'storybook-2': 'skipped',
      'shared-seed-desktop': 'success',
      'shared-seed-mobile': 'success',
    },
    shards: {
      storybook,
      'shared-seed-desktop': shardArtifacts(
        'shared-seed-desktop',
        manifest,
        plans['shared-seed-desktop'],
      ),
      'shared-seed-mobile': shardArtifacts(
        'shared-seed-mobile',
        manifest,
        plans['shared-seed-mobile'],
      ),
    },
  };
};

/** PRの文書のみの変更で共有 seed E2E が空になり、そのjobを飛ばした分割実行の成果物。 */
export const ciPartitionSkippedSharedSeedFixture = () => {
  const input = ciPartitionFixture();
  const { manifest, plans } = createCiPartitionManifest(input);
  const storybook = shardArtifacts('storybook', manifest, plans.storybook);
  return {
    ...input,
    manifest,
    jobResults: {
      planner: 'success',
      integration: 'skipped',
      'integration-2': 'skipped',
      'integration-3': 'skipped',

      isolated: 'skipped',
      'isolated-2': 'skipped',
      storybook: 'success',
      'storybook-2': 'skipped',
      'shared-seed-desktop': 'skipped',
      'shared-seed-mobile': 'skipped',
    },
    shards: { storybook },
  };
};

/** 実際の分割閾値を超える3ファイルと、2台それぞれのVitest証跡を生成する。 */
export const integrationOwnersFixture = () => {
  const input = fullRunFixture();
  const rows = Array.from({ length: 361 }, (_, i) => {
    const row = structuredClone(input.storyRow);
    if (isNil(row.execution)) throw new Error('fixture不足');
    row.profile = 'integration';
    row.runtime = 'vitest-node';
    row.execution = {
      ...row.execution,
      profile: 'integration',
      project: 'integration',
      runtime: 'vitest-node',
    };
    row.test = {
      ...row.test,
      file: `src/owner${i % 3}.integration.test.ts`,
      project: 'integration',
      testId: `case-${i}`,
      titlePath: [`case-${i}`],
    };
    row.key = verificationTestKey('integration', row.test);
    return row;
  });
  input.fullPlan.requirements = rows;
  input.registrations.tests = input.registrations.tests.filter(
    (row) => row.profile !== 'app',
  );
  const { manifest, plans } = createCiPartitionManifest(input);
  return {
    ...input,
    manifest,
    jobResults: {
      planner: 'success',
      integration: 'success',
      'integration-2': 'success',
      'integration-3': 'success',
      isolated: 'skipped',
      'isolated-2': 'skipped',
      storybook: 'skipped',
      'storybook-2': 'skipped',
      'shared-seed-desktop': 'skipped',
      'shared-seed-mobile': 'skipped',
    },
    shards: {
      integration: shardArtifacts('integration', manifest, plans.integration),
      'integration-2': shardArtifacts(
        'integration-2',
        manifest,
        plans['integration-2'],
      ),
      'integration-3': shardArtifacts(
        'integration-3',
        manifest,
        plans['integration-3'],
      ),
    },
  };
};

/** 同じspecのPCとスマホは同じ専用環境で確認する。 */
export const isolatedOwnersFixture = () => {
  const input = fullRunFixture();
  input.fullPlan.requirements = Array.from({ length: 80 }, (_, i) => {
    const row = structuredClone(input.isolatedRow);
    const project = i % 2 === 0 ? 'chromium' : 'mobile-chrome';
    row.test = {
      ...row.test,
      file: `e2e/isolated/case-${Math.floor(i / 8)}.spec.ts`,
      testId: `test-${i}`,
      project,
    };
    if (isNil(row.execution)) throw new Error('fixture不足');
    row.execution.project = project;
    row.key = verificationTestKey('isolated', row.test);
    return row;
  });
  input.registrations.tests = input.registrations.tests.filter(
    (row) => row.profile !== 'app',
  );
  const { manifest, plans } = createCiPartitionManifest(input);
  return {
    ...input,
    manifest,
    jobResults: {
      planner: 'success',
      integration: 'skipped',
      'integration-2': 'skipped',
      'integration-3': 'skipped',
      isolated: 'success',
      'isolated-2': 'success',
      storybook: 'skipped',
      'storybook-2': 'skipped',
      'shared-seed-desktop': 'skipped',
      'shared-seed-mobile': 'skipped',
    },
    shards: {
      isolated: shardArtifacts('isolated', manifest, plans.isolated),
      'isolated-2': shardArtifacts('isolated-2', manifest, plans['isolated-2']),
    },
  };
};

/** Storybookの2台に割り振った全登録を、別々の保存証跡として照合する。 */
export const storybookOwnersFixture = () => {
  const input = fullRunFixture();
  input.fullPlan.requirements = Array.from({ length: 144 }, (_, i) => {
    const row = structuredClone(input.storyRow);
    row.test.file = `.storybook/tests/case-${Math.floor(i / 8)}.spec.ts`;
    row.test.testId = `test-${i}`;
    row.key = verificationTestKey('storybook', row.test);
    return row;
  });
  input.registrations.tests = input.registrations.tests.filter(
    (row) => row.profile !== 'app',
  );
  const { manifest, plans } = createCiPartitionManifest(input);
  return {
    ...input,
    manifest,
    jobResults: {
      planner: 'success',
      integration: 'skipped',
      'integration-2': 'skipped',
      'integration-3': 'skipped',
      isolated: 'skipped',
      'isolated-2': 'skipped',
      storybook: 'success',
      'storybook-2': 'success',
      'shared-seed-desktop': 'skipped',
      'shared-seed-mobile': 'skipped',
    },
    shards: {
      storybook: shardArtifacts('storybook', manifest, plans.storybook),
      'storybook-2': shardArtifacts(
        'storybook-2',
        manifest,
        plans['storybook-2'],
      ),
    },
  };
};
