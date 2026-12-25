import { isNil } from 'ramda';

import {
  baselineDigest,
  baselineSchema,
  buildPendingItems,
  checkBaseline,
  isNewSourceDiagnostic,
} from './baseline';
import {
  COMMON_PENDING_PATH,
  checkCommonPending,
  compareCommonCriteria,
  readCommonTargets,
} from './commonCriteria';
import { readRequirements } from './criteria';
import {
  checkCriteriaPending,
  evaluateCriteriaCoverage,
  readCriteriaComparison,
} from './criteriaCoverage';
import { readCriteriaLinks } from './criteriaLinks';
import { discover } from './discover';
import { discoverIntegration } from './discoverIntegration';
import { bindDiscovery } from './discoveryBindings';
import { verifyGithubPushBootstrapApproval } from './githubEvent';
import {
  type GithubEventPolicy,
  githubEventPolicySchema,
} from './githubEventSchema';
import { impactRulesSchema } from './impactRulesSchema';
import { buildInventory } from './inventory';
import { loadLedgerWithLocations } from './ledger';
import { parseArtifact, readArtifact } from './ledgerArtifacts';
import { migrationsSchema } from './ledgerMigrationSchema';
import { verifyLedgerRebaselineApproval } from './ledgerRebaseline';
import { buildLegacy, checkLegacy, legacyManifestSchema } from './legacy';
import { checkAppRetireMigrations } from './legacyAppRetire';
import { checkDeferredLiveMigrations } from './legacyDeferredLive';
import { validateLegacyExecution } from './legacyExecution';
import { legacyExecutionSchema } from './legacyExecutionSchema';
import { checkAppLegacyMoves } from './legacyMigrationAudit';
import { verifyLegacyOrigins } from './legacyOrigin';
import {
  findUnknownImpactReferences,
  IMPACT_RULES_PATH,
} from './loadImpactRules';
import { resolveMigrationBase } from './migrationBase';
import { comparePolicy, validatePolicyMigrations } from './policy';
import { validateLedger } from './requirements';
import { loadProductAndStorySources } from './source';
import { StaticCoreIssuesError } from './staticLedgerFailure';
import { checkSurfaceState } from './surfaceGate';
import { createFixedSurfaceLineChanges } from './surfaceLineChanges';
import { surfacePendingKey } from './surfaceMigration';
import { buildSurfacePending } from './surfacePending';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';
import { withSurfaceNodes } from './surfaceProjection';
import {
  readRevisionFile,
  readRevisionLedger,
  verifyBootstrapApproval,
} from './trustedRevision';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { CommonSources } from './commonCriteria';
import type { StaticCollection } from './prepareVerification';

export const ARTIFACTS = {
  // コミットしていた頃の目録の場所。UI初期移行の観測元（過去のコミット）を読むときだけ使う。
  inventory: 'e2e/ledger/inventory.generated.json',
  baseline: 'e2e/ledger/pending-baseline.json',
  legacy: 'e2e/ledger/legacy-tests.generated.json',
  migrations: 'e2e/ledger/migrations.json',
  commonPending: COMMON_PENDING_PATH,
} as const;
export { migrationsSchema };
const LEGACY_EXECUTION = 'e2e/ledger/legacy-execution.json';
const serialize = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** M1の固定runnerを列挙する。ブラウザ・DB・test bodyは実行しない。 */
export const collectStaticState = async (
  root: string,
  revisions?: { base: string; head: string },
  onCollected?: (collection: StaticCollection) => void,
) => {
  const surfaceChanges = isNil(revisions)
    ? undefined
    : createFixedSurfaceLineChanges(root, revisions);
  const requirements = readRequirements(root);
  const { evidence: units, ...testLinks } = readCriteriaLinks(root);
  const inventory = buildInventory(...loadProductAndStorySources(root));
  const [
    ledgerResult,
    appResult,
    storybookResult,
    isolatedResult,
    integrationResult,
  ] = await Promise.allSettled([
    loadLedgerWithLocations(root),
    discover({
      root,
      profile: 'app',
      config: 'playwright.legacy-local.config.ts',
    }),
    discover({
      root,
      profile: 'storybook',
      config: '.storybook/playwright.config.ts',
    }),
    discover({
      root,
      profile: 'isolated',
      config: 'playwright.isolated.config.ts',
    }),
    discoverIntegration({ root }),
  ]);
  // 失敗時も他の列挙子を残さず、すべての終了を待ってから返す。
  if (ledgerResult.status === 'rejected') throw ledgerResult.reason;
  if (appResult.status === 'rejected') throw appResult.reason;
  if (storybookResult.status === 'rejected') throw storybookResult.reason;
  if (isolatedResult.status === 'rejected') throw isolatedResult.reason;
  if (integrationResult.status === 'rejected') throw integrationResult.reason;
  const { ledger, scenarioFiles } = ledgerResult.value;
  const caseLinks = ledger.scenarios.flatMap(({ scenarioId, cases }) => {
    const file = scenarioFiles.get(scenarioId);
    if (isNil(file)) throw new Error(`${scenarioId}: 台帳ファイルが不明です`);
    return cases.flatMap(({ caseId, layer, status, satisfies }) =>
      (satisfies ?? []).map((id) => ({ id, file, caseId, layer, status })),
    );
  });
  const reports = [
    appResult.value,
    storybookResult.value,
    isolatedResult.value,
  ];
  const bindings = bindDiscovery(ledger, [
    ...reports,
    integrationResult.value.discovery,
  ]);
  const validation = validateLedger({
    inventory: withSurfaceNodes(inventory),
    ledger,
    registrations: bindings.registrations,
  });
  const issues = [...bindings.issues, ...validation.issues];
  if (issues.length)
    throw new Error(`静的台帳の整合エラー: ${JSON.stringify(issues)}`);
  const baseline = baselineSchema.parse({
    schemaVersion: 1,
    items: buildPendingItems(
      validation.deficiencies.filter(
        ({ target }) => !target.startsWith('surface:'),
      ),
      inventory.diagnostics,
    ),
  });
  const legacy = await buildLegacy(root, reports);
  const commonState: CommonSources = {
    registrations: bindings.registrations,
    targets: readCommonTargets(root),
    units,
  };
  surfaceChanges?.assertUnchanged();
  onCollected?.({
    inventory,
    isolated: isolatedResult.value,
    storybook: storybookResult.value,
    integration: integrationResult.value,
  });
  return {
    ...(isNil(surfaceChanges) ? {} : { surfaceChanges }),
    inventory,
    ledger,
    criteriaState: { requirements, testLinks, caseLinks },
    commonState,
    baseline,
    legacy,
    registrations: bindings.registrations.length,
    surfacePending: buildSurfacePending(inventory, [
      ...validation.deficiencies,
      ...validation.excepted,
    ]),
  };
};

const formatMissingCriterionMigration = (
  downgrade: ReturnType<typeof evaluateCriteriaCoverage>['downgraded'][number],
) => {
  const at = downgrade.after ?? downgrade.before;
  const change = isNil(downgrade.status)
    ? '削除する'
    : ` ${downgrade.status} に変更する`;
  return `${at}: ${downgrade.id} を${change}には ${ARTIFACTS.migrations} に移行理由と参照先が必要です (deltaId: ${downgrade.delta.id})`;
};

/** 保存物の陳腐化、baseとの不足増加、契約縮小を独立して検査する。 */
export const checkStaticState = async ({
  root,
  state,
  revisions,
  bootstrapApproval,
  ledgerRebaselineApproval,
  directory,
  signal,
}: {
  root: string;
  state: StaticState;
  revisions: { base: string; head: string; eventPolicy?: GithubEventPolicy };
  bootstrapApproval?: string;
  ledgerRebaselineApproval?: string | undefined;
  directory?: string;
  signal?: AbortSignal;
}) => {
  const policy = isNil(revisions.eventPolicy)
    ? undefined
    : githubEventPolicySchema.parse(revisions.eventPolicy);
  const staticBase = policy?.staticBase;
  if (
    !isNil(policy) &&
    !isNil(staticBase) &&
    (revisions.head !== policy.head ||
      revisions.base !==
        (staticBase.kind === 'push-bootstrap' ? policy.head : staticBase.sha))
  )
    throw new Error('静的比較のbase/headがGitHubイベントと一致しません');
  if (
    !isNil(state.surfaceChanges) &&
    (state.surfaceChanges.base !== revisions.base ||
      state.surfaceChanges.revision !== revisions.head)
  )
    throw new Error('UI差分のbase/headが固定入力と一致しません。');
  const issues: LedgerIssue[] = [];
  if (readArtifact(root, ARTIFACTS.legacy) !== serialize(state.legacy))
    issues.push({
      code: 'STALE_ARTIFACT',
      subject: ARTIFACTS.legacy,
      message:
        '再抽出結果と保存物が一致しません。明示的に更新し差分を確認してください',
    });
  const head = baselineSchema.parse(
    parseArtifact(readArtifact(root, ARTIFACTS.baseline), ARTIFACTS.baseline),
  );
  const migrations = migrationsSchema.parse(
    parseArtifact(
      readArtifact(root, ARTIFACTS.migrations),
      ARTIFACTS.migrations,
    ),
  );
  const criteriaBase = readCriteriaComparison(root, revisions.base);
  const { issues: criteriaIssues, ...criteriaCoverage } =
    evaluateCriteriaCoverage(state.criteriaState, criteriaBase);
  issues.push(
    ...criteriaIssues,
    ...checkCriteriaPending(root, criteriaCoverage),
  );
  const { issues: commonIssues, ...commonCoverage } = compareCommonCriteria(
    root,
    revisions.base,
    state,
    criteriaBase.requirements.entries,
  );
  issues.push(
    ...commonIssues,
    ...checkCommonPending(
      commonCoverage.pending,
      readArtifact(root, ARTIFACTS.commonPending),
    ),
  );
  const baseText = readRevisionFile(root, revisions.base, ARTIFACTS.baseline);
  if (
    isNil(baseText) &&
    (staticBase?.kind === 'self' || staticBase?.kind === 'push-bootstrap')
  )
    throw new Error('固定HEADに保存済みbaselineがありません');
  const isPushBootstrap = staticBase?.kind === 'push-bootstrap';
  const isBaselineMissing = isNil(baseText);
  if (policy?.event === 'push' && (isPushBootstrap || isBaselineMissing)) {
    const { staticBase: pushBase } = policy;
    verifyGithubPushBootstrapApproval(
      {
        event: 'push',
        repository: policy.repository,
        ref: policy.eventRef,
        before:
          pushBase.kind === 'push-bootstrap' ? pushBase.before : pushBase.sha,
        head: policy.head,
        baselineDigest: baselineDigest(head),
      },
      bootstrapApproval,
    );
  }
  const eventLedger = await readRevisionLedger(root, revisions.base);
  const eventMigrationText = readRevisionFile(
    root,
    revisions.base,
    ARTIFACTS.migrations,
  );
  const eventLegacyText = readRevisionFile(
    root,
    revisions.base,
    ARTIFACTS.legacy,
  );
  if (
    policy?.event === 'pull_request' &&
    isBaselineMissing !== isNil(eventLegacyText)
  )
    throw new Error('PRの比較元にはbaselineとlegacy目録の両方が必要です');
  if (!isBaselineMissing && isNil(eventLegacyText))
    throw new Error('baseのlegacy目録が欠落しています');

  // キューの組の head は前もって分からないので、PR 用の初回承認（base・head を書く）を使えない。
  if (policy?.event === 'merge_group' && isBaselineMissing)
    throw new Error(
      'マージキューの比較元にbaselineがありません。初回導入はキューを通さずに行ってください',
    );
  const isBootstrap = isPushBootstrap || isBaselineMissing;
  if (isNil(baseText)) {
    // PRとローカル初回導入にも、固定した比較元・HEAD・baselineの承認が必要。
    if (policy?.event !== 'push')
      verifyBootstrapApproval(
        {
          base: revisions.base,
          head: revisions.head,
          digest: baselineDigest(head),
        },
        bootstrapApproval,
      );
    issues.push(
      ...checkBaseline({ base: head, head, current: state.baseline.items }),
    );
  } else {
    if (isNil(eventLedger)) throw new Error('baseの契約台帳が欠落しています');
    issues.push(
      ...checkBaseline({
        base: baselineSchema.parse(parseArtifact(baseText, ARTIFACTS.baseline)),
        head,
        current: state.baseline.items,
      }),
    );
  }
  let surface: Awaited<ReturnType<typeof checkSurfaceState>>;
  try {
    surface = await checkSurfaceState({
      root,
      state,
      revisions,
      artifacts: ARTIFACTS,
      ...(bootstrapApproval ? { bootstrapApproval } : {}),
      ...(isNil(directory) ? {} : { directory }),
      ...(isNil(signal) ? {} : { signal }),
    });
    if (isBootstrap && surface.addedDiagnostics.length)
      throw new SurfacePendingSubsetError(surface.addedDiagnostics);
  } catch (error) {
    // UI側の例外で、先に見つけたcore側の不一致を記録から落とさない。
    throw issues.length ? new StaticCoreIssuesError(issues, error) : error;
  }

  const historyBase = surface.receipt.surfaceMigrationHistory?.introductionSha;
  let baseLedger = eventLedger;
  let baseMigrationText = eventMigrationText;
  let baseLegacyText = eventLegacyText;
  if (!isNil(historyBase)) {
    // 公開比較元にある実行義務は、固定導入の履歴で上書きしない。
    if (
      !isBaselineMissing ||
      !isNil(eventLedger) ||
      !isNil(eventMigrationText) ||
      !isNil(eventLegacyText)
    )
      throw new Error('履歴再生の比較元に一部のcore台帳が存在します');
    baseLedger = await readRevisionLedger(root, historyBase);
    baseMigrationText = readRevisionFile(
      root,
      historyBase,
      ARTIFACTS.migrations,
    );
    baseLegacyText = readRevisionFile(root, historyBase, ARTIFACTS.legacy);
    if (isNil(baseLedger) || isNil(baseMigrationText) || isNil(baseLegacyText))
      throw new Error(
        '固定導入の履歴に契約台帳・移行記録・legacy目録が必要です',
      );
  }

  const previousMigrations = isNil(baseMigrationText)
    ? { schemaVersion: 1 as const, entries: [] }
    : migrationsSchema.parse(
        parseArtifact(baseMigrationText, ARTIFACTS.migrations),
      );
  // キューと main push では、PR の分岐点で書いた記録を引く（migrationBase.ts）。
  const migrationBase = resolveMigrationBase({
    root,
    base: revisions.base,
    head: revisions.head,
    policy,
  });
  const previousEntries = new Set(
    previousMigrations.entries.map((entry) => serialize(entry)),
  );
  // 比較元にある記録は照合に使わない（下の migration）ため、同じ分岐点から先に入った PR の
  // 記録と base が同じでも曖昧にならない。重複として止めるのは、比較元に無い記録どうしだけ。
  const bases = new Set<string>();
  for (const entry of migrations.entries) {
    const isPrevious = previousEntries.has(serialize(entry));
    if (!isPrevious && bases.has(entry.base))
      issues.push({
        code: 'DUPLICATE_MIGRATION_BASE',
        subject: entry.base,
        message: '同じbaseの移行記録が重複しています',
      });
    if (!isPrevious) bases.add(entry.base);
    if (entry.base !== migrationBase && !isPrevious)
      issues.push({
        code: 'UNRELATED_MIGRATION',
        subject: entry.base,
        message: '現在の比較baseに対応しない移行記録は追加・変更できません',
      });
  }
  for (const previous of previousMigrations.entries) {
    if (
      !migrations.entries.some(
        (entry) => serialize(entry) === serialize(previous),
      )
    )
      issues.push({
        code: 'REMOVED_MIGRATION_HISTORY',
        subject: previous.base,
        message: '既存の移行記録は保持してください',
      });
  }
  // 比較元にある記録は、同じ分岐点から先に入った別の PR のもの。その縮小は比較元の台帳に
  // 反映済みで差分が残らないため、検査中の変更の記録として照合しない。
  const migration = migrations.entries.find(
    (entry) =>
      entry.base === migrationBase && !previousEntries.has(serialize(entry)),
  );
  // 初回でも既存の契約・旧testが存在すれば比較を省略しない。
  const policyDeltas = [
    ...(isNil(baseLedger) ? [] : comparePolicy(baseLedger, state.ledger)),
    ...criteriaCoverage.downgraded.map(({ delta }) => delta),
    ...commonCoverage.narrowed,
  ].sort((left, right) => left.id.localeCompare(right.id));
  const downgradedByDelta = new Map(
    criteriaCoverage.downgraded.map((entry) => [entry.delta.id, entry]),
  );
  const narrowedByDelta = new Map(
    commonCoverage.narrowed.map((delta) => [delta.id, delta]),
  );
  issues.push(
    ...validatePolicyMigrations(policyDeltas, migration?.policy ?? []).map(
      (issue) => {
        const narrowed = narrowedByDelta.get(issue.subject);
        if (issue.code === 'MISSING_POLICY_MIGRATION' && !isNil(narrowed))
          return {
            ...issue,
            subject: narrowed.subject,
            message: `共通要件の適用を弱めるには ${ARTIFACTS.migrations} に移行理由と参照先が必要です (deltaId: ${narrowed.id})`,
          };
        const downgrade = downgradedByDelta.get(issue.subject);
        if (issue.code !== 'MISSING_POLICY_MIGRATION' || isNil(downgrade))
          return issue;
        return {
          ...issue,
          subject: downgrade.id,
          message: formatMissingCriterionMigration(downgrade),
        };
      },
    ),
  );
  // 変更影響規則の参照切れは差分検証の途中まで気づけないため、ここで検出する
  const impactRulesText = readArtifact(root, IMPACT_RULES_PATH);
  if (!isNil(impactRulesText))
    issues.push(
      ...findUnknownImpactReferences(
        impactRulesSchema.parse(JSON.parse(impactRulesText)),
        state.ledger,
      ).map((id) => ({
        code: 'IMPACT_RULE_UNKNOWN_REFERENCE',
        subject: id,
        message:
          '変更影響規則が、台帳に無い契約の対象または case を参照しています。',
      })),
    );
  if (!isNil(baseLegacyText)) {
    const baseLegacy = legacyManifestSchema.parse(
      parseArtifact(baseLegacyText, ARTIFACTS.legacy),
    );
    // 旧テスト実行台帳は比較元の状態そのものを読む。移行記録を引く比較元
    // （migrationBase、PR の分岐点）とは役割が違うので分けている。
    const comparisonSha = historyBase ?? revisions.base;
    const previousExecution = readRevisionFile(
      root,
      comparisonSha,
      LEGACY_EXECUTION,
    );
    const currentExecution = readArtifact(root, LEGACY_EXECUTION);
    const execution = isNil(currentExecution)
      ? null
      : legacyExecutionSchema.parse(
          parseArtifact(currentExecution, LEGACY_EXECUTION),
        );
    const baselineExecution = isNil(previousExecution)
      ? null
      : legacyExecutionSchema.parse(
          parseArtifact(previousExecution, LEGACY_EXECUTION),
        );
    // 延期した旧testは case に移せないため、本文変更と廃止は記録があるときだけ認める
    const deferredLive = isNil(execution)
      ? {
          issues: [],
          rebaselined: new Set<string>(),
          retired: new Set<string>(),
        }
      : checkDeferredLiveMigrations({
          base: baseLegacy,
          current: state.legacy,
          baseExecution: baselineExecution,
          execution,
          migrations: migration?.deferredLive ?? [],
        });
    // 退役させた app の test は、記録があるときだけ削除を認める
    const appRetire = isNil(execution)
      ? { issues: [], retired: new Set<string>() }
      : checkAppRetireMigrations({
          current: state.legacy,
          baseExecution: baselineExecution,
          execution,
          migrations: migration?.appRetire ?? [],
        });
    issues.push(
      ...checkLegacy(baseLegacy, state.legacy, migration?.legacy ?? [])
        .filter(
          ({ code, key }) =>
            !(code === 'CHANGED_LEGACY' && deferredLive.rebaselined.has(key)) &&
            !(
              code === 'REMOVED_LEGACY' &&
              (deferredLive.retired.has(key) || appRetire.retired.has(key))
            ),
        )
        .map(({ key, ...issue }) => ({ ...issue, subject: key })),
      ...deferredLive.issues,
      ...appRetire.issues,
    );
    if (isNil(execution)) {
      if (!isNil(previousExecution))
        issues.push({
          code: 'MISSING_LEGACY_EXECUTION',
          subject: LEGACY_EXECUTION,
          message: '既存の旧テスト実行台帳が必要です。',
        });
    } else {
      const validation = validateLegacyExecution({
        legacy: state.legacy,
        execution,
        baselineChanges: {
          rebaselined: deferredLive.rebaselined,
          retired: new Set([...deferredLive.retired, ...appRetire.retired]),
        },
        ...(isNil(baselineExecution) ? {} : { baselineExecution }),
      });
      const moveIssues = checkAppLegacyMoves({
        base: baseLegacy,
        current: state.legacy,
        comparisonSha: historyBase ?? migrationBase,
        migrations,
        execution,
      });
      if (
        validation.issues.length === 0 &&
        moveIssues.length === 0 &&
        deferredLive.issues.length === 0 &&
        appRetire.issues.length === 0
      )
        await verifyLegacyOrigins(root, execution);
      issues.push(
        ...validation.issues.map(({ key, ...issue }) => ({
          ...issue,
          subject: key,
        })),
        ...moveIssues,
      );
    }
  }
  if (!isBootstrap) {
    const core = issues
      .filter(isNewSourceDiagnostic)
      .map(({ subject }) => subject);
    try {
      verifyLedgerRebaselineApproval(
        { core, surface: surface.addedDiagnostics.map(surfacePendingKey) },
        ledgerRebaselineApproval,
        surface.addedDiagnostics,
      );
    } catch (error) {
      throw issues.length > core.length
        ? new StaticCoreIssuesError(issues, error)
        : error;
    }
  }
  state.surfaceChanges?.assertUnchanged();
  return {
    ...surface.receipt,
    issues: isBootstrap
      ? issues
      : issues.filter((issue) => !isNewSourceDiagnostic(issue)),
    policyDeltas,
    criteriaCoverage,
    commonCoverage,
    isBootstrap,
    ...(isPushBootstrap
      ? { historicalComparison: 'unavailable' as const }
      : policy?.event === 'push' && isBaselineMissing
        ? { historicalComparison: 'baseline-not-introduced' as const }
        : {}),
  };
};

type StaticState = Awaited<ReturnType<typeof collectStaticState>>;
export type { StaticState };
