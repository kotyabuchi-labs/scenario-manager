import {
  discoveredRegistrationsSchema,
  registrationKey,
} from '../testRegistrationDiscovery';
import { testRegistrationsSchema } from '../testRegistrations';

import { createHash } from 'node:crypto';

import type { TestRegistrations } from '../testRegistrations';

const PROJECTS = [
  'chromium',
  'mobile-chrome',
  'chromium-auth',
  'mobile-chrome-auth',
] as const;
const GUEST_FILES = {
  'e2e/smoke.spec.ts': ['トップを開く', '一覧へ進む'],
  'e2e/home.spec.ts': ['ホームを表示する'],
};
const AUTH_FILES = {
  'e2e/profile.spec.ts': ['プロフィールを表示する'],
  'e2e/home.spec.ts': ['ホームを表示する'],
};

const fingerprint = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/**
 * 共有 seed の登録目録の合成fixture。未ログインの2projectは3件、ログインの2projectは2件で、
 * smoke.spec は未ログインだけが持つ。すべてcaseに結んだ形で持つ。
 * 過去のコミットを読まず、件数を固定したまま選択・結果照合を検査する。
 */
export const createTestRegistrationsFixture = (): TestRegistrations =>
  testRegistrationsSchema.parse({
    schemaVersion: 1,
    tests: PROJECTS.flatMap((project) =>
      Object.entries(
        project.endsWith('-auth') ? AUTH_FILES : GUEST_FILES,
      ).flatMap(([file, titles]) =>
        titles.map((title, index) => {
          const identity = {
            project,
            file,
            titlePath: [title],
            repeatEachIndex: 0,
          };
          return {
            ...identity,
            key: registrationKey('app', identity),
            profile: 'app',
            expectedStatus: 'passed',
            annotations: [],
            fingerprint: fingerprint(`${file}:${title}`),
            serialGroup: null,
            caseId: `legacy.${file.slice(4, -8)}`,
            variant: project,
            binding: `${file.slice(4, -8)}-${index}`,
          };
        }),
      ),
    ),
    groups: [],
  });

/** 登録目録と同じ集合を、guard付きdiscoveryで列挙し直した形で返す。 */
export const discoveredRegistrationsFixture = (
  registrations: TestRegistrations,
) =>
  discoveredRegistrationsSchema.parse({
    schemaVersion: 1,
    tests: [],
    registered: structuredClone(registrations.tests),
    setups: [],
    groups: structuredClone(registrations.groups),
  });
