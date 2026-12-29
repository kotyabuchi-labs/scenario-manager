import { countBy, isNil } from 'ramda';

import { baselineDigest } from './baseline';
import { ciSnapshotOptions } from './ciSnapshotOptions';
import { captureInputs, compareInputs } from './fingerprint';
import { isFullPlanExecution } from './githubEventSchema';
import { captureGitSnapshot, readSnapshotFile } from './gitSnapshot';
import { mergeImpactGraphs } from './impactGraph';
import { writeArtifact } from './ledgerArtifacts';
import {
  IMPACT_RULES_PATH,
  loadImpactRules,
  matchesImpactPath,
} from './loadImpactRules';
import { PlaywrightSelectionRepresentationError } from './playwrightTestList';
import {
  prepareVerificationDetails,
  type StaticCollection,
} from './prepareVerification';
import { writeProgressStderr } from './progressStderr';
import { projectSelection, selectImpacts } from './select';
import { selectedPreparation } from './selectedPreparation';
import { selectionReason } from './selectionSchema';
import { buildSnapshotInventories } from './snapshotInventory';
import { checkStaticState, collectStaticState } from './staticGate';
import { recordStaticLedgerFailure } from './staticLedgerFailure';
import { surfaceSelectionBaseline } from './surfacePending';
import { resolveRevisions } from './trustedRevision';

import { isDeepStrictEqual } from 'node:util';

/** 全体整合を検査した後で、固定された旧・現ソースから実行集合を選ぶ。 */
export const prepareChangedVerification = async (input: {
  root: string;
  prefix: string;
  base?: string;
  env?: NodeJS.ProcessEnv;
  forceFull?: boolean;
  deferRunnerSelection?: boolean;
  onPhase?: (phase: 'static-ledger' | 'collection' | 'selection') => void;
  signal?: AbortSignal;
}) => {
  const { root, prefix } = input;
  const env = input.env ?? process.env;
  const save = (name: string, value: unknown) =>
    writeArtifact(
      root,
      `${prefix}/${name}.json`,
      `${JSON.stringify(value, null, 2)}\n`,
    );
  const initial = await captureInputs(root);
  input.signal?.throwIfAborted();
  const revisions = await resolveRevisions({
    root,
    env,
    ...(input.base ? { base: input.base } : {}),
  });
  const eventPolicy =
    revisions.mode === 'ci' ? revisions.eventPolicy : undefined;
  const forceFull =
    input.forceFull || isFullPlanExecution(eventPolicy?.execution);
  // 直接関係だけの選択は、shard に分けて流す CI の計画だけが使う。
  const isDirect =
    (input.deferRunnerSelection ?? false) &&
    eventPolicy?.execution === 'direct-plus-smoke';
  save('static', { status: 'running', ...revisions });
  let state: Awaited<ReturnType<typeof collectStaticState>> | undefined;
  let sharedCollection: StaticCollection | undefined;
  let result: Awaited<ReturnType<typeof checkStaticState>>;
  try {
    input.onPhase?.('static-ledger');
    state = await collectStaticState(
      root,
      revisions,
      input.deferRunnerSelection && eventPolicy
        ? (collection) => {
            sharedCollection = structuredClone(collection);
          }
        : undefined,
    );
    result = await checkStaticState({
      root,
      state,
      revisions,
      ledgerRebaselineApproval: env.E2E_LEDGER_REBASELINE_APPROVAL,
    });
  } catch (error) {
    throw recordStaticLedgerFailure({
      root,
      artifactPath: `${prefix}/static.json`,
      error,
      revisions,
      bindings: state?.inventory.surfaceAnalysis.bindings,
    });
  }
  const staticReport = {
    status: result.issues.length === 0 ? 'passed' : 'failed',
    ...revisions,
    ...result,
    baselineDigest: baselineDigest(state.baseline),
    registrations: state.registrations,
    pendingItems: state.baseline.items.length,
  };
  save('static', staticReport);
  if (result.issues.length > 0) {
    // 原因をCIのログから読めるよう、コードごとの件数だけを出す。対象と本文は証跡に残す。
    writeProgressStderr(
      `[e2e-static] ${JSON.stringify({
        failure: 'STATIC_LEDGER_ISSUES',
        artifactPath: `${prefix}/static.json`,
        issueCounts: countBy(({ code }) => code, result.issues),
      })}\n`,
    );
    throw new Error('変更選択前の全体静的検査に失敗しました。');
  }
  input.signal?.throwIfAborted();
  input.onPhase?.('collection');
  const prepared = await prepareVerificationDetails(
    root,
    sharedCollection
      ? { inputs: initial, collection: sharedCollection }
      : undefined,
  );
  if (
    Object.values(compareInputs(initial, prepared.inputs)).some(
      (paths) => paths.length > 0,
    )
  )
    throw new Error('静的検査中に実行入力が変化しました。');
  input.onPhase?.('selection');
  const captureOptions = {
    root,
    ...(isNil(eventPolicy)
      ? {
          base: revisions.base,
          expectedHead: revisions.head,
          mode: revisions.mode,
        }
      : ciSnapshotOptions(eventPolicy)),
    runtimeInputPaths: prepared.inputs.files.map(({ path }) => path),
  };
  const capture = captureGitSnapshot(captureOptions);
  save('git-start', capture.snapshot);
  const currentRules = readSnapshotFile(capture, 'working', IMPACT_RULES_PATH);
  if (isNil(currentRules)) throw new Error('変更影響規則がありません。');
  const rules = loadImpactRules({
    current: currentRules.toString('utf8'),
    base:
      readSnapshotFile(capture, 'base', IMPACT_RULES_PATH)?.toString('utf8') ??
      null,
    ledger: prepared.ledger,
  });
  // traceImpact は変更パス自身を必ず含む。環境規則に直接一致すれば、
  // graph の内容にかかわらず selectImpacts が全 non-app 登録を要求する。
  const environmentPaths = [rules.current, rules.base].flatMap((version) =>
    isNil(version)
      ? []
      : [...version.alwaysFull, ...version.databaseWide].flatMap((rule) =>
          rule.isEnvironment ? rule.paths : [],
        ),
  );
  const environmentForcesAll =
    isDirect &&
    capture.snapshot.changedPaths.some(({ oldPath, newPath }) =>
      [oldPath, newPath].some(
        (path) =>
          !isNil(path) &&
          environmentPaths.some((pattern) => matchesImpactPath(path, pattern)),
      ),
    );
  const skipGraphForPolicy =
    isFullPlanExecution(eventPolicy?.execution) || environmentForcesAll;
  let graph: ReturnType<typeof mergeImpactGraphs>;
  try {
    // 全件が確定したCIでは差分選定用のグラフは不要。静的検査と入力照合は維持する。
    graph = mergeImpactGraphs(
      skipGraphForPolicy ? null : buildSnapshotInventories(capture),
    );
  } catch {
    // 現行依存で旧graphを再現できない場合、由来を偽装せず全件へ戻す。
    graph = mergeImpactGraphs(null);
  }
  const selectionInput = {
    snapshot: capture.snapshot,
    graph,
    skipGraphForPolicy,
    rules,
    fullPlan: prepared.plan,
    ledger: prepared.ledger,
    registrations: prepared.registrations,
    baseline: surfaceSelectionBaseline(state.baseline, state.surfacePending),
    ...(forceFull ? { forceFull: true } : {}),
    isDirect,
  };
  let decision = selectImpacts(selectionInput);
  if (environmentForcesAll) {
    const expected = prepared.plan.requirements
      .filter((row) => row.profile !== 'app')
      .map((row) => row.key)
      .sort();
    if (!isDeepStrictEqual(decision.requestedRequiredKeys, expected))
      throw new Error('環境変更で必須の全登録が選ばれていません。');
  }
  let effective = projectSelection({
    decision,
    fullPlan: prepared.plan,
    ledger: prepared.ledger,
    registrations: prepared.registrations,
  });
  if (
    !input.deferRunnerSelection &&
    decision.mode === 'partial' &&
    !isNil(effective)
  ) {
    try {
      selectedPreparation(prepared, effective);
    } catch (error) {
      if (!(error instanceof PlaywrightSelectionRepresentationError))
        throw error;
      decision = selectImpacts({ ...selectionInput, forceFull: true });
      decision.reasons.push(
        selectionReason('RUNNER_SELECTION_UNREPRESENTABLE'),
      );
      effective = projectSelection({
        decision,
        fullPlan: prepared.plan,
        ledger: prepared.ledger,
        registrations: prepared.registrations,
      });
    }
  }
  save('decision', decision);
  save('effective-selection', effective);
  const checkpoint = async (phase: string) => {
    input.signal?.throwIfAborted();
    const currentInputs = await captureInputs(root);
    if (
      Object.values(compareInputs(initial, currentInputs)).some(
        (paths) => paths.length > 0,
      )
    )
      throw new Error('変更選択後に実行入力が変化しました。');
    const current = captureGitSnapshot({
      ...captureOptions,
      runtimeInputPaths: currentInputs.files.map(({ path }) => path),
    });
    save('git-end', { phase, ...current.snapshot });
    if (current.snapshot.digest !== capture.snapshot.digest)
      throw new Error('変更選択後にGit snapshotが変化しました。');
    return current.snapshot;
  };
  await checkpoint('selection-ready');
  return {
    revisions,
    eventPolicy,
    prepared,
    inventory: state.inventory,
    capture,
    graph,
    rules,
    decision,
    effective,
    staticReport,
    checkpoint,
  };
};
