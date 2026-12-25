import { isNil } from 'ramda';
import { z } from 'zod';

import { discoverySchema, discoveryTestSchema } from './discoverySchema';
import { createTestSourceFingerprint } from './testSourceFingerprint';
import { readTestTags } from './testTags';

import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

import type { DiscoveredTest, Discovery } from './discoverySchema';

const text = z.string().trim().min(1);
export const registrationEntrySchema = discoveryTestSchema
  .pick({
    file: true,
    titlePath: true,
    project: true,
    repeatEachIndex: true,
    expectedStatus: true,
    annotations: true,
  })
  .extend({
    key: text,
    profile: text,
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    serialGroup: text.nullable(),
  });
export const discoveredRegistrationsSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    tests: z.array(registrationEntrySchema),
    registered: z.array(
      registrationEntrySchema.extend({
        caseId: text,
        variant: text,
        binding: text,
      }),
    ),
    setups: z.array(registrationEntrySchema),
    groups: z.array(
      z.strictObject({
        id: text,
        profile: text,
        project: z.string(),
        file: text,
        reason: text,
        testKeys: z.array(text).min(1),
      }),
    ),
  })
  .superRefine((manifest, context) => {
    const keys = new Set<string>();
    for (const entry of [
      ...manifest.tests,
      ...manifest.registered,
      ...manifest.setups,
    ]) {
      if (keys.has(entry.key))
        context.addIssue({
          code: 'custom',
          message: `登録identity重複: ${entry.key}`,
        });
      if (entry.key !== registrationKey(entry.profile, entry))
        context.addIssue({
          code: 'custom',
          message: `登録identityがフィールドと一致しません: ${entry.key}`,
        });
      keys.add(entry.key);
    }
  });
/** 内部test IDとsource位置を除く、runner登録の恒久identity。 */
export const registrationKey = (
  profile: string,
  test: Pick<
    DiscoveredTest,
    'project' | 'file' | 'titlePath' | 'repeatEachIndex'
  >,
) =>
  JSON.stringify([
    profile,
    test.project,
    test.file,
    test.titlePath,
    test.repeatEachIndex,
  ]);

/** 未登録test・ID付きtest・setupを分離し、serial suiteの全登録を保持する。 */
export const discoverTestRegistrations = async (
  root: string,
  reports: Discovery[],
): Promise<DiscoveredRegistrations> => {
  const physicalRoot = await realpath(root);
  const sources = new Map<
    string,
    ReturnType<typeof createTestSourceFingerprint>
  >();
  const manifest: DiscoveredRegistrations = {
    schemaVersion: 1,
    tests: [],
    registered: [],
    setups: [],
    groups: [],
  };
  const groups = new Map<string, DiscoveredRegistrations['groups'][number]>();
  for (const input of reports) {
    const report = discoverySchema.parse(input);
    if (report.errors.length > 0)
      throw new Error(`test列挙が失敗しています: ${report.profile}`);
    for (const test of report.tests) {
      let inspect = sources.get(test.file);
      if (isNil(inspect)) {
        if (
          test.file.includes('\\') ||
          isAbsolute(test.file) ||
          test.file.split('/').includes('..')
        )
          throw new Error(`不正なtestパス: ${test.file}`);
        const file = await realpath(resolve(root, test.file));
        const path = relative(physicalRoot, file);
        if (isAbsolute(path) || path === '..' || path.startsWith(`..${sep}`))
          throw new Error(`testがproject外を参照しています: ${test.file}`);
        inspect = createTestSourceFingerprint(
          test.file,
          await readFile(file, 'utf8'),
        );
        sources.set(test.file, inspect);
      }
      const source = inspect(test);
      const key = registrationKey(report.profile, test);
      const serialGroup = isNil(source.serialScope)
        ? null
        : `serial:${createHash('sha256')
            .update(
              JSON.stringify([
                report.profile,
                test.project,
                test.file,
                source.serialScope,
              ]),
            )
            .digest('hex')}`;
      const entry = registrationEntrySchema.parse({
        key,
        profile: report.profile,
        file: test.file,
        project: test.project,
        titlePath: test.titlePath,
        repeatEachIndex: test.repeatEachIndex,
        expectedStatus: test.expectedStatus,
        annotations: test.annotations,
        fingerprint: source.fingerprint,
        serialGroup,
      });
      const tags = readTestTags(test.tags);
      if (test.isSetup) {
        if (!isNil(tags))
          throw new Error(`setupを業務caseとして登録できません: ${key}`);
        manifest.setups.push(entry);
      } else if (isNil(tags)) manifest.tests.push(entry);
      else manifest.registered.push({ ...entry, ...tags });
      if (!test.isSetup && !isNil(serialGroup)) {
        const group = groups.get(serialGroup) ?? {
          id: serialGroup,
          profile: report.profile,
          project: test.project,
          file: test.file,
          reason: 'ASTで宣言されたserial suite全体を選択する',
          testKeys: [],
        };
        group.testKeys.push(key);
        groups.set(serialGroup, group);
      }
    }
  }
  const sort = <T extends { key: string }>(items: T[]) =>
    items.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  sort(manifest.tests);
  sort(manifest.registered);
  sort(manifest.setups);
  manifest.groups = [...groups.values()].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  for (const group of manifest.groups) group.testKeys.sort();
  return discoveredRegistrationsSchema.parse(manifest);
};

type DiscoveredRegistrations = z.infer<typeof discoveredRegistrationsSchema>;
export type { DiscoveredRegistrations };
