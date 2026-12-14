import { isNil } from 'ramda';

import { legacyKey, legacyManifestSchema } from './legacy';
import {
  legacyExecutionResultsSchema,
  legacyExecutionSchema,
  legacyExecutionTargetKey,
} from './legacyExecutionSchema';

import type { LegacyManifest } from './legacy';
import type {
  LegacyExecution,
  LegacyExecutionEntry,
  LegacyExecutionResult,
} from './legacyExecutionSchema';

type LegacyExecutionIssue = { code: string; key: string; message: string };
type LegacyExecutionInput = {
  legacy: unknown;
  execution: unknown;
  baselineExecution?: unknown;
  /** 比較元で延期した旧testのうち、記録で本文変更・廃止を認めた key。 */
  deferredLiveChanges?: DeferredLiveChanges;
  results?: unknown;
};
type DeferredLiveChanges = {
  rebaselined: ReadonlySet<string>;
  retired: ReadonlySet<string>;
};
type AddIssue = (code: string, key: string, message: string) => void;
type LegacyEntry = LegacyManifest['tests'][number];
type RegisteredEntry = LegacyManifest['registered'][number];

const controlAnnotations = (annotations: LegacyEntry['annotations']) =>
  annotations
    .filter(({ type }) => ['skip', 'fixme', 'fail'].includes(type))
    .map(({ type, description }) => JSON.stringify([type, description ?? null]))
    .sort();
const hasBusinessAnnotation = (annotations: LegacyEntry['annotations']) =>
  annotations.some(({ type }) =>
    ['skip', 'fixme', 'fail', 'only', 'todo'].includes(type),
  );
const sameAnnotations = (
  left: LegacyEntry['annotations'],
  right: LegacyEntry['annotations'],
) =>
  JSON.stringify(controlAnnotations(left)) ===
  JSON.stringify(controlAnnotations(right));

const entriesByKey = (
  manifest: LegacyExecution,
  code: string,
  add: AddIssue,
) => {
  const entries = new Map<string, LegacyExecutionEntry>();
  for (const entry of manifest.entries) {
    if (entries.has(entry.key))
      add(code, entry.key, '実行先が重複しています。');
    entries.set(entry.key, entry);
  }
  return entries;
};

const checkBaseline = (
  baseline: LegacyExecution,
  current: Map<string, LegacyExecutionEntry>,
  add: AddIssue,
  deferredLive: DeferredLiveChanges,
) => {
  const previous = entriesByKey(baseline, 'DUPLICATE_BASELINE', add);
  for (const entry of current.values()) {
    const old = previous.get(entry.key);
    if (isNil(old)) {
      if (entry.disposition !== 'registered')
        add('NEW_EXECUTION_ENTRY', entry.key, '信頼するbaseにない実行先です。');
      continue;
    }
    if (
      old.disposition === 'registered' ||
      entry.disposition === 'registered'
    ) {
      if (
        old.disposition !== 'registered' ||
        entry.disposition !== 'registered' ||
        JSON.stringify(old.registration) !== JSON.stringify(entry.registration)
      )
        add(
          'REGISTERED_BASELINE_CHANGED',
          entry.key,
          '通常caseの登録内容や旧testとの区分を変更できません。',
        );
      continue;
    }
    if (
      old.fingerprint !== entry.fingerprint &&
      !(
        old.disposition === 'deferred-live' &&
        entry.disposition === 'deferred-live' &&
        deferredLive.rebaselined.has(entry.key)
      )
    )
      add(
        'BASELINE_FINGERPRINT_CHANGED',
        entry.key,
        '旧testの本文を新しい基準へ自動更新できません。',
      );
    if (
      old.disposition === 'replacement' &&
      (entry.disposition !== 'replacement' ||
        JSON.stringify(old.origin) !== JSON.stringify(entry.origin) ||
        JSON.stringify(old.replacement) !== JSON.stringify(entry.replacement))
    )
      add(
        'REPLACEMENT_BASELINE_CHANGED',
        entry.key,
        '固定した置換元・置換先を変更できません。',
      );
    if (
      entry.disposition !== 'local' &&
      // 延期・local から置き換えへは、CI で流す側へ移るので認める
      !(
        entry.disposition === 'replacement' &&
        (old.disposition === 'local' || old.disposition === 'deferred-live')
      ) &&
      (old.disposition !== entry.disposition ||
        ('expectedAnnotation' in entry &&
          (!('expectedAnnotation' in old) ||
            !sameAnnotations(
              [old.expectedAnnotation],
              [entry.expectedAnnotation],
            ))))
    )
      add(
        'NEW_EXCLUSION',
        entry.key,
        '新しい未実行分類またはskip条件への変更は認められません。',
      );
  }
  for (const key of previous.keys())
    if (!current.has(key) && !deferredLive.retired.has(key))
      add('REMOVED_EXECUTION_ENTRY', key, '旧testの実行先が失われています。');
};

const checkDeclaredState = (
  source: LegacyEntry,
  entry: LegacyExecutionEntry,
  add: AddIssue,
) => {
  if (
    (entry.disposition === 'local' ||
      entry.disposition === 'replacement' ||
      entry.disposition === 'deferred-live') &&
    (source.expectedStatus !== 'passed' ||
      controlAnnotations(source.annotations).length > 0)
  )
    add(
      'LEGACY_STATE_MISMATCH',
      entry.key,
      'skip/fixme/expected-failure登録をlocal成功として扱えません。',
    );
  if (
    entry.disposition === 'existing-fixme' &&
    (source.expectedStatus !== 'skipped' ||
      !sameAnnotations(source.annotations, [entry.expectedAnnotation]))
  )
    add(
      'LEGACY_STATE_MISMATCH',
      entry.key,
      '既存fixmeの登録状態とannotationが一致しません。',
    );
  if (
    entry.disposition === 'existing-skip' &&
    (source.expectedStatus === 'passed'
      ? controlAnnotations(source.annotations).length > 0
      : source.expectedStatus !== 'skipped' ||
        !sameAnnotations(source.annotations, [entry.expectedAnnotation]))
  )
    add(
      'LEGACY_STATE_MISMATCH',
      entry.key,
      '既存skipの登録状態とannotationが一致しません。',
    );
};

const checkResults = (
  results: LegacyExecutionResult[],
  entries: Map<string, LegacyExecutionEntry>,
  registered: Map<string, RegisteredEntry>,
  add: AddIssue,
) => {
  const seen = new Set<string>();
  for (const result of results) {
    if (seen.has(result.key))
      add('DUPLICATE_RESULT', result.key, '同じ登録の結果が重複しています。');
    seen.add(result.key);
    const entry = entries.get(result.key);
    if (isNil(entry)) {
      add('UNKNOWN_RESULT', result.key, '実行先台帳にない結果です。');
      continue;
    }
    const expectedFingerprint =
      entry.disposition === 'replacement'
        ? registered.get(legacyExecutionTargetKey(entry))?.fingerprint
        : entry.fingerprint;
    if (
      entry.disposition === 'replacement'
        ? result.originFingerprint !== entry.fingerprint
        : !isNil(result.originFingerprint)
    )
      add(
        'RESULT_ORIGIN_FINGERPRINT_MISMATCH',
        result.key,
        '置換元fingerprintの証跡が一致しません。',
      );
    if (result.fingerprint !== expectedFingerprint)
      add(
        'RESULT_FINGERPRINT_MISMATCH',
        result.key,
        '実行したtestのfingerprintが一致しません。',
      );
    if (entry.disposition === 'deferred-live') {
      add(
        'DEFERRED_TEST_EXECUTED',
        result.key,
        '外部依存として延期したtestをlocalで実行しています。',
      );
      continue;
    }
    if (
      entry.disposition === 'local' ||
      entry.disposition === 'replacement' ||
      entry.disposition === 'registered'
    ) {
      if (
        result.status !== 'passed' ||
        result.expectedStatus !== 'passed' ||
        (entry.disposition === 'local'
          ? controlAnnotations(result.annotations).length > 0
          : hasBusinessAnnotation(result.annotations))
      )
        add(
          'LOCAL_RESULT_FAILED',
          result.key,
          'local testはskipやexpected-failureを含まない成功が必要です。',
        );
    } else if (
      result.status !== 'skipped' ||
      result.expectedStatus !== 'skipped' ||
      !sameAnnotations(result.annotations, [entry.expectedAnnotation])
    )
      add(
        'EXCLUSION_RESULT_MISMATCH',
        result.key,
        '既存skip/fixmeの結果または理由が宣言と一致しません。',
      );
  }
  for (const entry of entries.values())
    if (entry.disposition !== 'deferred-live' && !seen.has(entry.key))
      add('RESULT_MISSING', entry.key, '実行すべき登録の結果がありません。');
};

/**
 * appの旧test集合を検証する。setupとcase登録済みStorybookは対象外。
 * 構造不正はthrow、集合・状態不整合はissuesへ返す。results省略は静的検査のみ。
 * baselineExecutionはCIの信頼するbaseから渡し、現行JSONを代入して承認しない。
 */
export const validateLegacyExecution = (input: LegacyExecutionInput) => {
  const legacy = legacyManifestSchema.parse(input.legacy);
  const execution = legacyExecutionSchema.parse(input.execution);
  const issues: LegacyExecutionIssue[] = [];
  const add: AddIssue = (code, key, message) =>
    issues.push({ code, key, message });
  const source = new Map(
    legacy.tests
      .filter((entry) => entry.profile === 'app')
      .map((entry) => [entry.key, entry]),
  );
  const separate = new Set(
    [
      ...legacy.setups,
      ...legacy.registered,
      ...legacy.tests.filter((entry) => entry.profile !== 'app'),
    ].map(({ key }) => key),
  );
  const entries = entriesByKey(execution, 'DUPLICATE_EXECUTION', add);
  const registered = new Map(
    legacy.registered
      .filter(({ profile }) => profile === 'app')
      .map((entry) => [entry.key, entry]),
  );
  const currentKeys = new Set([...source.keys(), ...registered.keys()]);
  const runtimeKeys = new Set<string>();
  const targets = new Set<string>();
  for (const entry of entries.values()) {
    if (
      entry.disposition !== 'replacement' &&
      entry.disposition !== 'registered'
    )
      continue;
    const targetKey = legacyExecutionTargetKey(entry);
    if (runtimeKeys.has(targetKey))
      add(
        'DUPLICATE_EXECUTION_TARGET',
        entry.key,
        '同じ現在登録を複数の実行先へ割り当てられません。',
      );
    runtimeKeys.add(targetKey);
    const target = registered.get(targetKey);
    const claim =
      entry.disposition === 'replacement'
        ? entry.replacement
        : entry.registration;
    const cleanTarget =
      !isNil(target) &&
      target.caseId === claim.caseId &&
      target.variant === claim.variant &&
      target.binding === claim.binding &&
      target.expectedStatus === 'passed' &&
      !hasBusinessAnnotation(target.annotations);
    if (!isNil(target)) {
      const targetId = JSON.stringify([
        target.profile,
        target.project,
        target.repeatEachIndex,
        target.caseId,
        target.variant,
        target.binding,
      ]);
      if (targets.has(targetId))
        add(
          entry.disposition === 'replacement'
            ? 'DUPLICATE_REPLACEMENT_TARGET'
            : 'DUPLICATE_REGISTERED_TARGET',
          entry.key,
          'caseの実行条件が重複しています。',
        );
      targets.add(targetId);
    }
    if (entry.disposition === 'registered') {
      if (!cleanTarget || target.fingerprint !== entry.fingerprint)
        add(
          'REGISTERED_APP_MISMATCH',
          entry.key,
          '通常caseの登録または現在のfingerprintが一致しません。',
        );
      if (source.has(entry.key))
        add(
          'REGISTERED_ORIGIN_COLLISION',
          entry.key,
          '既存の旧登録を通常caseで代替できません。',
        );
      continue;
    }
    const origin = entry.origin.registration;
    if (
      origin.profile !== 'app' ||
      origin.key !== entry.key ||
      origin.key !== legacyKey(origin.profile, origin) ||
      origin.fingerprint !== entry.fingerprint
    )
      add(
        'REPLACEMENT_ORIGIN_MISMATCH',
        entry.key,
        '置換元の完全な旧app登録identityが一致しません。',
      );
    if (targetKey !== entry.key && currentKeys.has(entry.key))
      add(
        'REPLACEMENT_ORIGIN_STILL_REGISTERED',
        entry.key,
        '別の登録へ移した置換元が現在も実行登録に残っています。',
      );
    const original = source.get(entry.key);
    if (!isNil(original) && JSON.stringify(original) !== JSON.stringify(origin))
      add(
        'REPLACEMENT_ORIGIN_MISMATCH',
        entry.key,
        '置換元と旧目録の登録が一致しません。',
      );
    if (isNil(original)) source.set(entry.key, origin);
    if (
      !cleanTarget ||
      target.profile !== origin.profile ||
      target.project !== origin.project ||
      target.repeatEachIndex !== origin.repeatEachIndex ||
      target.serialGroup !== origin.serialGroup
    )
      add(
        'REPLACEMENT_TARGET_MISMATCH',
        entry.key,
        '現在の登録済みapp caseと置換契約が一致しません。',
      );
  }
  for (const key of registered.keys())
    if (!runtimeKeys.has(key))
      add(
        'REGISTERED_APP_UNMAPPED',
        key,
        '登録済みapp caseに対応する実行先がありません。',
      );
  if (source.size === 0 && registered.size === 0)
    add('EMPTY_LEGACY', 'app', '旧app testの登録集合が空です。');
  for (const entry of entries.values()) {
    if (entry.disposition === 'registered') continue;
    const original = source.get(entry.key);
    if (isNil(original)) {
      add(
        separate.has(entry.key) ? 'OUT_OF_SCOPE_ENTRY' : 'UNKNOWN_ENTRY',
        entry.key,
        '旧app test集合にない実行先です。setupと登録済みcaseは別に検証してください。',
      );
      continue;
    }
    if (entry.fingerprint !== original.fingerprint)
      add(
        'FINGERPRINT_MISMATCH',
        entry.key,
        '旧test登録とfingerprintが一致しません。',
      );
    checkDeclaredState(original, entry, add);
  }
  for (const key of source.keys())
    if (!entries.has(key))
      add('EXECUTION_MISSING', key, '旧testの実行先がありません。');
  if ('baselineExecution' in input)
    checkBaseline(
      legacyExecutionSchema.parse(input.baselineExecution),
      entries,
      add,
      input.deferredLiveChanges ?? {
        rebaselined: new Set(),
        retired: new Set(),
      },
    );
  const resultsChecked = 'results' in input;
  if (resultsChecked)
    checkResults(
      legacyExecutionResultsSchema.parse(input.results),
      entries,
      registered,
      add,
    );
  const count = (disposition: LegacyExecutionEntry['disposition']) =>
    execution.entries.filter((entry) => entry.disposition === disposition)
      .length;
  return {
    issues: issues.sort((left, right) => {
      const a = JSON.stringify([left.key, left.code]);
      const b = JSON.stringify([right.key, right.code]);
      return a < b ? -1 : a > b ? 1 : 0;
    }),
    resultsChecked,
    counts: {
      total: execution.entries.length,
      local: count('local'),
      replacement: count('replacement'),
      registered: count('registered'),
      existingSkip: count('existing-skip'),
      existingFixme: count('existing-fixme'),
      deferredLive: count('deferred-live'),
    },
  };
};

export type { LegacyExecutionInput, LegacyExecutionIssue };
