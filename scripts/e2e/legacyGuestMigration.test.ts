import { describe, expect, it } from 'vitest';

import { legacyKey } from './legacy';
import { checkAppLegacyMoves } from './legacyMigrationAudit';
import {
  aggregateLegacyResults,
  parseLegacyProjectResults,
} from './legacyResults';
import { createLegacySelection } from './legacySelection';

import type { LedgerMigrations } from './ledgerMigrationSchema';
import type { LegacyManifest } from './legacy';
import type { LegacyExecution } from './legacyExecutionSchema';

type Entry = LegacyManifest['tests'][number];
type Registration = Pick<
  LegacyManifest['registered'][number],
  'caseId' | 'variant' | 'binding'
>;

const mobile = 'mobile-chrome';
const desktop = 'chromium';
const group = 'ゲストの公開画面';
const skipReason = {
  type: 'skip',
  description: 'モバイルに操作が存在しない',
} as const;

const entry = (
  file: string,
  title: string,
  fingerprint: string,
  project = mobile,
): Entry => {
  const identity = {
    file,
    project,
    titlePath: [group, title],
    repeatEachIndex: 0,
  };
  return {
    ...identity,
    key: legacyKey('app', identity),
    profile: 'app',
    expectedStatus: 'passed',
    annotations: [],
    serialGroup: null,
    fingerprint: fingerprint.repeat(64),
  };
};

const original = entry('e2e/old-public.spec.ts', '従来のゲスト操作', 'a');
const relocated = {
  ...entry('e2e/public-flow.spec.ts', 'ゲストの閲覧フロー', 'b'),
  caseId: 'guest-public-flow',
  variant: 'guest',
  binding: 'main',
};
const registered = {
  ...entry('e2e/public-flow.spec.ts', '新しい直接リンクの確認', 'c'),
  caseId: 'guest-direct-link',
  variant: 'guest',
  binding: 'main',
};
const existingSkip = entry(
  'e2e/public-list.spec.ts',
  'モバイルでは非表示',
  'd',
);
const otherProject = entry(
  'e2e/desktop-public.spec.ts',
  'PCの公開一覧',
  'e',
  desktop,
);

const fixture = () => {
  const legacy: LegacyManifest = {
    schemaVersion: 1,
    tests: [existingSkip, otherProject],
    registered: [relocated, registered],
    setups: [],
    groups: [],
  };
  const execution: LegacyExecution = {
    schemaVersion: 1,
    entries: [
      {
        key: original.key,
        fingerprint: original.fingerprint,
        disposition: 'replacement',
        reason: '同じゲスト操作を現行フローへ移す',
        origin: { revision: '1'.repeat(40), registration: original },
        replacement: {
          targetKey: relocated.key,
          caseId: relocated.caseId,
          variant: relocated.variant,
          binding: relocated.binding,
        },
      },
      {
        key: registered.key,
        fingerprint: registered.fingerprint,
        disposition: 'registered',
        registration: {
          caseId: registered.caseId,
          variant: registered.variant,
          binding: registered.binding,
        },
      },
      {
        key: existingSkip.key,
        fingerprint: existingSkip.fingerprint,
        disposition: 'existing-skip',
        reason: skipReason.description,
        expectedAnnotation: skipReason,
      },
      {
        key: otherProject.key,
        fingerprint: otherProject.fingerprint,
        disposition: 'local',
      },
    ],
  };
  return {
    legacy: structuredClone(legacy),
    currentLegacy: structuredClone(legacy),
    execution: structuredClone(execution),
    project: mobile,
  };
};

const auditFixture = () => {
  const { legacy: current, execution } = fixture();
  const replacement = execution.entries.find(
    (entry) => entry.key === original.key,
  );
  if (replacement?.disposition !== 'replacement')
    throw new Error('移行監査のfixtureがありません。');
  const comparisonSha = replacement.origin.revision;
  const base = {
    ...current,
    tests: [...current.tests, original],
    registered: [],
  };
  const migrations: LedgerMigrations = {
    schemaVersion: 1,
    entries: [
      {
        base: comparisonSha,
        policy: [],
        legacy: [
          { from: original.key, to: relocated.key, reason: replacement.reason },
        ],
      },
    ],
  };
  return {
    input: { base, current, comparisonSha, migrations, execution },
    replacement,
  };
};

describe('ゲストapp test移行の双方向監査', () => {
  it('基準・理由・新旧キーが一致する移行と真正な新規caseを受け入れる', () => {
    const { input } = auditFixture();
    expect(checkAppLegacyMoves(input)).toEqual([]);
  });

  it.each([
    'reason',
    'base',
    'targetKey',
  ] as const)('%sだけが違う置換を両方向の不一致として拒否する', (field) => {
    const { input, replacement } = auditFixture();
    if (field === 'reason') replacement.reason = '異なる移行理由';
    else if (field === 'base') replacement.origin.revision = '2'.repeat(40);
    else replacement.replacement.targetKey = registered.key;
    expect(
      checkAppLegacyMoves(input).map(({ code, subject }) => [code, subject]),
    ).toEqual([
      ['LEGACY_MOVE_PROOF_MISSING', original.key],
      ['LEGACY_MOVE_EXECUTION_MISSING', original.key],
    ]);
  });

  it('移行記録を残したまま移動先を真正な新規caseに偽装しても拒否する', () => {
    const { input } = auditFixture();
    const disguised: LegacyExecution['entries'][number] = {
      key: relocated.key,
      fingerprint: relocated.fingerprint,
      disposition: 'registered',
      registration: {
        caseId: relocated.caseId,
        variant: relocated.variant,
        binding: relocated.binding,
      },
    };
    input.execution.entries = input.execution.entries.map((entry) =>
      entry.key === original.key ? disguised : entry,
    );
    expect(
      checkAppLegacyMoves(input).map(({ code, subject }) => [code, subject]),
    ).toEqual([['LEGACY_MOVE_EXECUTION_MISSING', original.key]]);
  });
});

const row = (source: Entry, claim?: Registration, skipped = false) => {
  const { project } = source;
  const file = source.file.slice('e2e/'.length);
  const annotations: Entry['annotations'] = skipped ? [{ ...skipReason }] : [];
  const attempt = {
    status: skipped ? 'skipped' : 'passed',
    retry: 0,
    annotations: structuredClone(annotations),
    errors: [],
  };
  const test = {
    projectName: project,
    projectId: project,
    status: skipped ? 'skipped' : 'expected',
    expectedStatus: attempt.status,
    annotations,
    results: [attempt],
  };
  const spec = {
    title: source.titlePath.at(-1),
    file,
    ok: true,
    tags: claim
      ? [
          `case:${claim.caseId}`,
          `variant:${claim.variant}`,
          `binding:${claim.binding}`,
        ]
      : [],
    tests: [test],
  };
  return {
    suite: {
      title: file,
      file,
      specs: [],
      suites: [{ title: group, file, specs: [spec] }],
    },
    spec,
    test,
    attempt,
  };
};

const reportFor = (project: string, rows: ReturnType<typeof row>[]) => {
  const skipped = rows.filter(({ test }) => test.status === 'skipped').length;
  return {
    config: {
      projects: [{ name: project, id: project, retries: 0, repeatEach: 1 }],
    },
    suites: rows.map(({ suite }) => suite),
    errors: [],
    stats: {
      expected: rows.length - skipped,
      skipped,
      unexpected: 0,
      flaky: 0,
    },
  };
};

const mobileReport = () => {
  const movedRow = row(relocated, relocated);
  const newRow = row(registered, registered);
  const skippedRow = row(existingSkip, undefined, true);
  return {
    movedRow,
    newRow,
    skippedRow,
    report: reportFor(mobile, [movedRow, newRow, skippedRow]),
  };
};

describe('ファイルを移したゲストtestと新規caseの実行結果', () => {
  it('現行の物理キーだけをtest-listに選び、既存mobile skipも実行対象に含める', () => {
    const input = fixture();
    const selection = createLegacySelection(input);
    expect(selection.keys).toEqual(
      [existingSkip.key, relocated.key, registered.key].sort(),
    );
    expect(selection.keys).not.toContain(original.key);
    expect(selection.testList.split('\n').filter(Boolean)).toEqual(
      selection.entries.map(
        ({ file, titlePath }) =>
          `[${mobile}] › ${file.slice(4)} › ${titlePath.join(' › ')}`,
      ),
    );
    expect(selection.testList).not.toContain('old-public.spec.ts');
    expect(createLegacySelection({ ...input, project: desktop }).keys).toEqual([
      otherProject.key,
    ]);
  });

  it('移動元の旧義務キーと新旧fingerprintを保持し、新規caseにはoriginを付けない', () => {
    const { report } = mobileReport();
    const results = parseLegacyProjectResults({ ...fixture(), report });
    expect(results).toEqual([
      {
        key: original.key,
        originFingerprint: original.fingerprint,
        fingerprint: relocated.fingerprint,
        status: 'passed',
        expectedStatus: 'passed',
        annotations: [],
      },
      {
        key: registered.key,
        fingerprint: registered.fingerprint,
        status: 'passed',
        expectedStatus: 'passed',
        annotations: [],
      },
      {
        key: existingSkip.key,
        fingerprint: existingSkip.fingerprint,
        status: 'skipped',
        expectedStatus: 'skipped',
        annotations: [skipReason],
      },
    ]);
    expect(results[1]).not.toHaveProperty('originFingerprint');
  });

  it.each([
    'movedRow',
    'newRow',
  ] as const)('%sのcase・variant・bindingが違えば同じ物理キーでも拒否する', (subject) => {
    for (const tag of ['case', 'variant', 'binding']) {
      const value = mobileReport();
      const spec = value[subject].spec;
      spec.tags = spec.tags.map((entry) =>
        entry.startsWith(`${tag}:`) ? `${tag}:incorrect` : entry,
      );
      expect(() =>
        parseLegacyProjectResults({ ...fixture(), report: value.report }),
      ).toThrow('case/variant/binding');
    }
  });

  it('現行の結果がそろっても旧物理キーの余分な結果は拒否する', () => {
    const { report } = mobileReport();
    report.suites.push(row(original, relocated).suite);
    report.stats.expected += 1;
    expect(() => parseLegacyProjectResults({ ...fixture(), report })).toThrow(
      '未選択/未知/deferred',
    );
  });

  it('discoveryに旧物理キーが残っている場合は選ばず拒否する', () => {
    const value = fixture();
    value.currentLegacy.tests.push(structuredClone(original));
    expect(() => createLegacySelection(value)).toThrow();
  });

  it.each([
    'movedRow',
    'newRow',
  ] as const)('%sが新しいskipにすり替われば拒否する', (subject) => {
    const value = mobileReport();
    const { test, attempt } = value[subject];
    const changed = { type: 'skip', description: '実行中に追加されたskip' };
    test.status = 'skipped';
    test.expectedStatus = 'skipped';
    test.annotations = [changed];
    attempt.status = 'skipped';
    attempt.annotations = [changed];
    value.report.stats.expected -= 1;
    value.report.stats.skipped += 1;
    expect(() =>
      parseLegacyProjectResults({ ...fixture(), report: value.report }),
    ).toThrow('project結果');
  });

  it('既存mobile skipの理由をtestとattemptの両方で変えても拒否する', () => {
    const { skippedRow, report } = mobileReport();
    const changed = { ...skipReason, description: '異なる理由' };
    skippedRow.test.annotations = [changed];
    skippedRow.attempt.annotations = [changed];
    expect(() => parseLegacyProjectResults({ ...fixture(), report })).toThrow(
      'project結果',
    );
  });

  it('移動先の行が別projectからの結果なら拒否する', () => {
    const { movedRow, report } = mobileReport();
    movedRow.test.projectName = desktop;
    movedRow.test.projectId = desktop;
    expect(() => parseLegacyProjectResults({ ...fixture(), report })).toThrow(
      '別project',
    );
  });

  it('集約では移動先の結果を旧義務に帰属させ、物理キーへの差し替えを拒否する', () => {
    const input = fixture();
    const mobileResults = parseLegacyProjectResults({
      ...input,
      report: mobileReport().report,
    });
    const desktopResults = parseLegacyProjectResults({
      ...input,
      project: desktop,
      report: reportFor(desktop, [row(otherProject)]),
    });
    const projects = [
      { project: mobile, results: mobileResults },
      { project: desktop, results: desktopResults },
    ];
    expect(
      aggregateLegacyResults({ ...input, projects }).map(({ key }) => key),
    ).toEqual([
      original.key,
      registered.key,
      existingSkip.key,
      otherProject.key,
    ]);
    projects[0] = {
      project: mobile,
      results: mobileResults.map((result) =>
        result.key === original.key
          ? { ...result, key: relocated.key }
          : result,
      ),
    };
    expect(() => aggregateLegacyResults({ ...input, projects })).toThrow(
      'project結果',
    );
  });
});
