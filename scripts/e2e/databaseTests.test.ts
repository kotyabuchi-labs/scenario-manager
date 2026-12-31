import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runDatabaseTests } from './databaseTests';
import { runLocalCommand } from './environmentCommands';
import { fixtureContext } from './fixtures/fixtureApi';

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('./environmentCommands', () => ({ runLocalCommand: vi.fn() }));

const DATABASE_ID = 'd'.repeat(64);
let workdir = '';
let output = '';

/** prove の結果だけを変え、container への操作は記録する。 */
const run = async (prove: { fails: boolean; report: string }) => {
  const { manifest } = fixtureContext().connection;
  manifest.workdir = workdir;
  manifest.resources.containers = [
    {
      id: DATABASE_ID,
      name: `supabase_db_${manifest.projectId}`,
      createdAt: '2026-12-30T00:00:00.000Z',
      projectLabel: manifest.projectId,
      imageId: `sha256:${'a'.repeat(64)}`,
    },
  ];
  vi.mocked(runLocalCommand).mockImplementation(
    async (_tool, _args, options) => {
      if (isNil(options.log)) return '';
      writeFileSync(options.log, prove.report);
      if (prove.fails) throw new Error('prove failed');
      return prove.report;
    },
  );
  return runDatabaseTests(
    '/repo',
    manifest,
    process.env,
    new AbortController().signal,
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  workdir = mkdtempSync(join(tmpdir(), 'e2e-database-tests-'));
  output = '';
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(workdir, { recursive: true, force: true });
});

describe('専用DBでのpgTAPの実行', () => {
  it.each([
    { fails: false, report: 'All tests successful.' },
    { fails: true, report: 'not ok 3 - 未ログインは読めない' },
  ])('結果を返し、内容をログに出して、pgTAPを片付ける（失敗: $fails）', async (prove) => {
    expect(await run(prove)).toBe(!prove.fails);
    expect(output).toContain(prove.report);
    const commands = vi
      .mocked(runLocalCommand)
      .mock.calls.map(([tool, args]) => [tool, ...args].join(' '));
    expect(commands).toEqual([
      `docker cp ${join('/repo', 'supabase', 'tests')} ${DATABASE_ID}:/tmp/database-tests`,
      expect.stringContaining('CREATE EXTENSION pgtap'),
      expect.stringContaining(`docker exec ${DATABASE_ID} prove `),
      expect.stringContaining('DROP EXTENSION pgtap'),
    ]);
  });
});
