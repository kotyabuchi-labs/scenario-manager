import { isNil } from 'ramda';
import { z } from 'zod';

import { discoveryTestSchema } from './discoverySchema';
import { legacyKey, legacyManifestSchema } from './legacy';
import { validateLegacyExecution } from './legacyExecution';
import {
  legacyExecutionResultsSchema,
  legacyExecutionSchema,
  legacyExecutionTargetKey,
} from './legacyExecutionSchema';
import {
  createLegacySelection,
  legacyAppEntries,
  validateLegacyDiscovery,
} from './legacySelection';
import { readTestTags } from './testTags';

import type { LegacyExecutionResult } from './legacyExecutionSchema';
import type { LegacySelectionInput } from './legacySelection';

// Playwright 1.57は実行時annotationへ宣言位置を付加する。
// 位置の形を検証した後、台帳が定義するtype/descriptionだけへ正規化する。
const annotations = z.array(
  discoveryTestSchema.shape.annotations.element
    .extend({
      location: z
        .strictObject({
          file: z.string().min(1),
          line: z.number().int().positive(),
          column: z.number().int().positive(),
        })
        .optional(),
    })
    .transform(({ type, description }) =>
      typeof description === 'string' ? { type, description } : { type },
    ),
);
const status = discoveryTestSchema.shape.expectedStatus;
const attemptSchema = z.object({
  status,
  retry: z.literal(0),
  errors: z.array(z.unknown()).length(0),
  error: z.never().optional(),
  annotations,
});
const testSchema = z.object({
  projectName: z.string().min(1),
  projectId: z.string().min(1),
  expectedStatus: status,
  status: z.enum(['expected', 'skipped']),
  annotations,
  results: z.array(attemptSchema).length(1),
});
const specSchema = z.object({
  title: z.string().min(1),
  file: z.string().min(1),
  ok: z.literal(true),
  tags: z.array(z.string()).default([]),
  tests: z.array(testSchema).length(1),
});
const suiteSchema = z.object({
  title: z.string(),
  file: z.string().min(1),
  specs: z.array(specSchema),
  get suites(): z.ZodOptional<z.ZodArray<typeof suiteSchema>> {
    return z.array(suiteSchema).optional();
  },
});
const reportSchema = z.object({
  config: z.object({
    projects: z.array(
      z.object({
        name: z.string(),
        id: z.string(),
        retries: z.literal(0),
        repeatEach: z.literal(1),
      }),
    ),
  }),
  suites: z.array(suiteSchema),
  errors: z.array(z.unknown()).length(0),
  stats: z.object({
    expected: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
    unexpected: z.literal(0),
    flaky: z.literal(0),
  }),
});
const annotationIdentity = (value: z.infer<typeof annotations>) =>
  JSON.stringify(value.map((entry) => JSON.stringify(entry)).sort());

const checkProject = (
  input: LegacySelectionInput,
  results: LegacyExecutionResult[],
) => {
  const selection = createLegacySelection(input);
  const legacy = legacyManifestSchema.parse(input.legacy);
  const execution = legacyExecutionSchema.parse(input.execution);
  const keys = new Set(selection.keys);
  const validation = validateLegacyExecution({
    legacy: {
      ...legacy,
      tests: legacy.tests.filter((entry) => keys.has(entry.key)),
      registered: legacy.registered.filter((entry) => keys.has(entry.key)),
    },
    execution: {
      ...execution,
      entries: execution.entries.filter((entry) =>
        keys.has(legacyExecutionTargetKey(entry)),
      ),
    },
    results,
  });
  if (validation.issues.length > 0)
    // どの登録が食い違ったかを、台帳の key と code で示す（テスト名だけで秘密は含まない）
    throw new Error(
      `project結果が旧test実行先と一致しません。\n${validation.issues
        .map((issue) => `${issue.code} ${issue.key}: ${issue.message}`)
        .join('\n')}`,
    );
};

/**
 * 公式JSON reportの一project分だけを検査する。fingerprintはreportに存在しないため、
 * 現在のguard付きdiscoveryと旧台帳の一致を確認してから付与する。
 */
export const parseLegacyProjectResults = (
  input: LegacySelectionInput & { report: unknown },
): LegacyExecutionResult[] => {
  const selection = createLegacySelection(input);
  const report = reportSchema.parse(input.report);
  const execution = legacyExecutionSchema.parse(input.execution);
  const dispositions = new Map(
    execution.entries.map((entry) => [legacyExecutionTargetKey(entry), entry]),
  );
  const projects = report.config.projects.filter(
    (project) => project.name === input.project,
  );
  const project = projects[0];
  if (projects.length !== 1 || isNil(project))
    throw new Error('reportのproject設定が一致しません。');
  const entries = new Map(selection.entries.map((entry) => [entry.key, entry]));
  const results: LegacyExecutionResult[] = [];
  let expected = 0;
  let skipped = 0;
  const visit = (
    suite: z.infer<typeof suiteSchema>,
    titles: string[],
    file: string,
  ) => {
    if (suite.file !== file)
      throw new Error('reportのsuite/fileが一致しません。');
    for (const spec of suite.specs) {
      if (spec.file !== file)
        throw new Error('reportのspec/fileが一致しません。');
      const test = spec.tests[0];
      const attempt = test?.results[0];
      if (
        isNil(test) ||
        isNil(attempt) ||
        test.projectName !== input.project ||
        test.projectId !== project.id
      )
        throw new Error('reportに別projectまたは不正なattemptがあります。');
      const key = legacyKey('app', {
        project: input.project,
        file: `e2e/${file}`,
        titlePath: [...titles, spec.title],
        repeatEachIndex: 0,
      });
      const entry = entries.get(key);
      if (isNil(entry))
        throw new Error('reportに未選択/未知/deferredの結果があります。');
      if (
        annotationIdentity(test.annotations) !==
          annotationIdentity(attempt.annotations) ||
        (attempt.status === 'skipped'
          ? test.status !== 'skipped'
          : test.status !== 'expected')
      )
        throw new Error(
          'reportの最終状態またはannotationがattemptと一致しません。',
        );
      if (test.status === 'expected') expected += 1;
      else skipped += 1;
      const disposition = dispositions.get(key);
      if (isNil(disposition))
        throw new Error('reportに実行先が未定義の結果があります。');
      // Playwright 1.57の公式JSON reporterはタグ先頭の@を除去する。
      const tags = readTestTags(spec.tags.map((tag) => `@${tag}`));
      const claim =
        disposition.disposition === 'replacement'
          ? disposition.replacement
          : disposition.disposition === 'registered'
            ? disposition.registration
            : null;
      if (!isNil(claim)) {
        if (
          isNil(tags) ||
          tags.caseId !== claim.caseId ||
          tags.variant !== claim.variant ||
          tags.binding !== claim.binding
        )
          throw new Error('登録済み結果のcase/variant/bindingが一致しません。');
      } else if (!isNil(tags)) {
        throw new Error('未移行legacyの結果に予約caseタグがあります。');
      }
      results.push({
        key: disposition.key,
        ...(disposition.disposition === 'replacement'
          ? { originFingerprint: disposition.fingerprint }
          : {}),
        fingerprint: entry.fingerprint,
        status: attempt.status,
        expectedStatus: test.expectedStatus,
        annotations: test.annotations,
      });
    }
    for (const child of suite.suites ?? [])
      visit(child, [...titles, child.title], file);
  };
  for (const suite of report.suites) visit(suite, [], suite.file);
  if (
    report.stats.expected !== expected ||
    report.stats.skipped !== skipped ||
    expected + skipped !== selection.keys.length
  )
    throw new Error('reportのstats/総件数が選択集合と一致しません。');
  checkProject(input, results);
  return results;
};

/** 部分project成功を全体成功にせず、全projectの非deferred登録を照合する。 */
export const aggregateLegacyResults = (
  input: Omit<LegacySelectionInput, 'project'> & {
    projects: { project: string; results: unknown }[];
    /** CIの固定planから導いた実行project。指定しない場合は従来の全projectを要求する。 */
    verifiedProjects?: readonly string[];
  },
): LegacyExecutionResult[] => {
  const { legacy } = validateLegacyDiscovery(input);
  const execution = legacyExecutionSchema.parse(input.execution);
  const allProjects = new Set(
    legacyAppEntries(legacy).map((entry) => entry.project),
  );
  const expected = new Set(input.verifiedProjects ?? allProjects);
  if (
    expected.size === 0 ||
    (!isNil(input.verifiedProjects) &&
      expected.size !== input.verifiedProjects.length) ||
    [...expected].some((project) => !allProjects.has(project))
  )
    throw new Error('集約projectが未知または重複しています。');
  const seen = new Set<string>();
  const results: LegacyExecutionResult[] = [];
  for (const value of input.projects) {
    if (seen.has(value.project) || !expected.has(value.project))
      throw new Error('集約projectが未知または重複しています。');
    seen.add(value.project);
    const partial = legacyExecutionResultsSchema.parse(value.results);
    checkProject({ ...input, project: value.project }, partial);
    results.push(...partial);
  }
  if (seen.size !== expected.size)
    throw new Error('全projectの結果が揃っていません。');
  // project毎のcheckProjectは部分でも必須。full時の全体照合はそのまま維持する。
  if (expected.size === allProjects.size) {
    const validation = validateLegacyExecution({ legacy, execution, results });
    if (validation.issues.length > 0)
      throw new Error('全体結果が旧test実行先と一致しません。');
  }
  return results;
};
