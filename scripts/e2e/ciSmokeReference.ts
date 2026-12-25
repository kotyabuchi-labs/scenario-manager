import { isNil } from 'ramda';

import { parseArtifact } from './ledgerArtifacts';
import { ARTIFACTS } from './staticGate';
import { registrationKey } from './testRegistrationDiscovery';
import {
  type TestRegistrations,
  testRegistrationsSchema,
} from './testRegistrations';
import { readRevisionFile } from './trustedRevision';

import { createHash } from 'node:crypto';

import type { GithubEventPolicy } from './githubEventSchema';

export const APP_SMOKE_FILE = 'e2e/smoke.spec.ts';
const projects = ['chromium', 'mobile-chrome'];
const entriesPerProject = 7;
export const smokeControlAnnotations = new Set([
  'skip',
  'fixme',
  'fail',
  'todo',
  'only',
]);

type CiSmokeReference = {
  revision: string;
  registrations: TestRegistrations;
};

/** 固定fileの smoke を結ぶ caseId。固定fileの全登録をこの1つの case に結ぶ。 */
export const APP_SMOKE_CASE = 'app-smoke';

/** 固定fileの全登録をcanonical keyにし、欠落や非実行区分を拒否する。 */
export const appSmokeKeys = (registrations: TestRegistrations) => {
  const rows = registrations.tests.filter(
    ({ file }) => file === APP_SMOKE_FILE,
  );
  const caseKeys = new Set(
    registrations.tests
      .filter(
        ({ caseId, binding }) =>
          caseId === APP_SMOKE_CASE && binding === 'main',
      )
      .map(({ key }) => key),
  );
  const keys = rows.map((row) => registrationKey(row.profile, row)).sort();
  if (
    rows.some(({ key }) => !caseKeys.has(key)) ||
    rows.length !== projects.length * entriesPerProject ||
    new Set(keys).size !== rows.length ||
    projects.some(
      (project) =>
        rows.filter((row) => row.project === project).length !==
        entriesPerProject,
    ) ||
    rows.some(
      (row) =>
        row.profile !== 'app' ||
        row.key !== registrationKey(row.profile, row) ||
        row.expectedStatus !== 'passed' ||
        row.annotations.some(({ type }) => smokeControlAnnotations.has(type)),
    )
  )
    throw new Error(
      `固定 app smoke（${APP_SMOKE_FILE}）の全登録（${rows.length}件）が、app smoke のcase登録（${projects.join('・')} で${entriesPerProject}件ずつ、passed で skip 等の印なし）と一致しません。`,
    );
  return keys;
};

export const digestAppSmokeKeys = (keys: readonly string[]) =>
  createHash('sha256')
    .update(`${JSON.stringify(keys)}\n`)
    .digest('hex');

/** PR の静的比較元にある目録から、固定smokeの登録を読む。 */
export const readCiSmokeReference = (
  root: string,
  policy: Extract<GithubEventPolicy, { event: 'pull_request' }>,
): CiSmokeReference => {
  const base = policy.staticBase.sha;
  const baseRegistrations = readRevisionFile(
    root,
    base,
    ARTIFACTS.registrations,
  );
  const missing = [
    ...(isNil(baseRegistrations) ? [ARTIFACTS.registrations] : []),
    ...(isNil(readRevisionFile(root, base, ARTIFACTS.baseline))
      ? [ARTIFACTS.baseline]
      : []),
  ];
  if (isNil(baseRegistrations) || missing.length > 0)
    throw new Error(
      `静的比較元（${base}）に固定smokeの照合に要るファイルがありません: ${missing.join(', ')}`,
    );
  return {
    revision: base,
    registrations: testRegistrationsSchema.parse(
      parseArtifact(baseRegistrations, ARTIFACTS.registrations),
    ),
  };
};

export type { CiSmokeReference };
