import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanupFixture } from '../../e2e/fixtures/fixtureCleanup';
import { FIXTURE_PARENT_REFERENCES } from '../../e2e/fixtures/fixtureCleanupRelations';
import { createFixtureJournal } from '../../e2e/fixtures/fixtureManifest';
import { sharedSeedFilterTagName } from '../../e2e/fixtures/fixtureSchema';
import { EXPECTED_ENVIRONMENT_CATALOG } from './environmentCatalogExpected';
import {
  createFeedbackCleanupFixture,
  feedback,
} from './fixtures/environment/feedbackCleanup';
import {
  createCleanupFixture,
  scenario,
  session,
  user,
} from './fixtures/environment/fixtureCleanup';

import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  assertConnection: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('./environmentCredentials', () => ({
  assertFixtureConnection: mocks.assertConnection,
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertConnection.mockReset();
});
const setup = () => {
  const value = createFeedbackCleanupFixture();
  mocks.createClient.mockReturnValue(value.client);
  return value;
};

const tagId = '01J00000000000000000000008';
const setupWithTag = () => {
  const value = createCleanupFixture('shared-seed-suite');
  mocks.createClient.mockReturnValue(value.client);
  const name = sharedSeedFilterTagName(value.journal.ownerTag);
  value.manifest.resources.push(
    { resource: { kind: 'tags', id: tagId, name }, status: 'created' },
    {
      resource: { kind: 'scenario_tags', scenarioId: scenario.id, tagId },
      status: 'reserved',
    },
  );
  const tag = { tag_id: tagId, name };
  const link = { scenario_id: scenario.id, tag_id: tagId };
  value.rows.set('tags', [tag]);
  value.rows.set('scenario_tags', [link]);
  return { ...value, tag, link };
};

describe('親削除による記録外の行変更を防ぐ', () => {
  it('固定catalogにある全incoming FKと検査一覧が完全一致する', () => {
    const expected = EXPECTED_ENVIRONMENT_CATALOG.constraints
      .filter((constraint) => constraint.type === 'f')
      .flatMap((constraint) => {
        const match =
          /^FOREIGN KEY \(([^)]+)\) REFERENCES (users|scenarios|game_sessions|feedbacks|tags)\(/.exec(
            constraint.definition,
          );
        if (isNil(match)) return [];
        return [
          { parent: match[2], table: constraint.table, column: match[1] },
        ];
      });
    const key = (value: {
      parent: string | undefined;
      table: string;
      column: string | undefined;
    }) => JSON.stringify([value.parent, value.table, value.column]);
    expect(FIXTURE_PARENT_REFERENCES.map(key).sort()).toEqual(
      expected.map(key).sort(),
    );
    expect(
      expected.filter((reference) => reference.parent !== 'feedbacks'),
    ).toHaveLength(30);
    expect(expected).toHaveLength(35);
  });

  it('未記録participantを残し、session削除とscenarioのSET NULLを止める', async () => {
    const value = setup();
    const foreign = {
      session_id: session.id,
      user_id: '01J00000000000000000000999',
    };
    value.rows.get('session_participants')?.push(foreign);
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.status).toBe('incomplete');
    expect(result.issues).toContainEqual({
      code: 'REFERENCE_REMAINS',
      resource: `game_sessions:${session.id}`,
      reference: { table: 'session_participants', column: 'session_id' },
    });
    expect(value.rows.get('session_participants')).toContainEqual(foreign);
    expect(value.deleted).not.toContain('game_sessions');
    expect(value.deleted).not.toContain('scenarios');
    expect(value.deleted).not.toContain('users');
    expect(value.deleted).not.toContain('auth-user');
  });

  // 利用者の投稿と、投稿に付いた要素は、親を所有していれば必ず所有になり、未記録でも回収する
  // （fixtureFeedbackElementCleanup.test.ts）。親を守る対象にならないので外す。
  it.each(
    FIXTURE_PARENT_REFERENCES.filter(
      ({ table }) => table !== 'feedbacks' && table !== 'feedback_elements',
    ),
  )('$table / $column の未記録行がある親 $parent を削除しない', async (reference) => {
    const value = reference.parent === 'tags' ? setupWithTag() : setup();
    const ids = {
      feedbacks: feedback.id,
      tags: tagId,
      users: user.id,
      scenarios: scenario.id,
      game_sessions: session.id,
    };
    const foreign = {
      [reference.column]: ids[reference.parent],
      fixture_foreign_row: true,
    };
    value.rows.set(reference.table, [
      ...(value.rows.get(reference.table) ?? []),
      foreign,
    ]);
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.status).toBe('incomplete');
    expect(value.deleted).not.toContain(reference.parent);
    expect(value.rows.get(reference.table)).toContainEqual(foreign);
  });

  it('予約済みの付与を複合キーで先に消し、無関係なタグと付与を残す', async () => {
    const value = setupWithTag();
    const otherTag = { tag_id: 'other-tag', name: '別タグ' };
    const otherLink = {
      scenario_id: 'other-scenario',
      tag_id: otherTag.tag_id,
    };
    value.rows.get('tags')?.push(otherTag);
    value.rows.get('scenario_tags')?.push(otherLink);

    expect(await cleanupFixture(value.connection, value.journal)).toMatchObject(
      {
        status: 'complete',
        remaining: [],
      },
    );
    expect(value.deleted.indexOf('scenario_tags')).toBeLessThan(
      value.deleted.indexOf('tags'),
    );
    expect(value.deleted.indexOf('scenario_tags')).toBeLessThan(
      value.deleted.indexOf('scenarios'),
    );
    expect(value.observed).toContainEqual({
      table: 'scenario_tags',
      deleting: true,
      filters: value.link,
    });
    expect(value.observed).toContainEqual({
      table: 'tags',
      deleting: true,
      filters: value.tag,
    });
    expect(value.rows.get('tags')).toEqual([otherTag]);
    expect(value.rows.get('scenario_tags')).toEqual([otherLink]);
  });

  it('予約済み付与の削除が失敗したらタグとシナリオの両親を残す', async () => {
    const value = setupWithTag();
    value.deleteErrors.add('scenario_tags');
    expect(await cleanupFixture(value.connection, value.journal)).toMatchObject(
      {
        status: 'incomplete',
      },
    );
    expect(value.deleted).not.toContain('tags');
    expect(value.deleted).not.toContain('scenarios');
    expect(value.rows.get('scenario_tags')).toEqual([value.link]);
  });

  it('所有タグと同じIDでも名前が違えば付与もタグも削除しない', async () => {
    const value = setupWithTag();
    const replacement = { ...value.tag, name: '別タグ' };
    value.rows.set('tags', [replacement]);
    expect(await cleanupFixture(value.connection, value.journal)).toMatchObject(
      {
        status: 'incomplete',
        issues: expect.arrayContaining([
          { code: 'OWNERSHIP_MISMATCH', resource: `tags:${tagId}` },
        ]),
      },
    );
    expect(value.deleted).not.toContain('tags');
    expect(value.deleted).not.toContain('scenario_tags');
    expect(value.rows.get('scenario_tags')).toEqual([value.link]);
    expect(value.rows.get('tags')).toEqual([replacement]);
  });

  it('未記録session_linksのtable/columnだけを実journalへ保存する', async () => {
    const value = setup();
    const base = resolve('test-results');
    await mkdir(base, { recursive: true });
    const directory = await mkdtemp(join(base, 'fixture-reference-'));
    if (!resolve(directory).startsWith(`${base}${sep}fixture-reference-`))
      throw new Error('テスト所有外です。');
    try {
      const connection = {
        ...value.connection,
        manifest: { ...value.connection.manifest, workdir: directory },
      };
      const { project, workerIndex, caseId, retry } = value.journal.owner;
      const journal = await createFixtureJournal(connection, {
        project,
        workerIndex,
        caseId,
        retry,
      });
      for (const { resource } of value.manifest.resources) {
        await journal.reserve(resource);
        await journal.record(resource);
      }
      value.rows.set('session_links', [
        {
          session_id: session.id,
          label: 'private-row-value',
          url: 'https://secret.example/path',
        },
      ]);
      const result = await cleanupFixture(connection, journal);
      const diagnostic = {
        code: 'REFERENCE_REMAINS',
        resource: `game_sessions:${session.id}`,
        reference: { table: 'session_links', column: 'session_id' },
      };
      expect(result.issues).toContainEqual(diagnostic);
      const saved = await readFile(journal.path, 'utf8');
      expect(JSON.parse(saved).cleanup.issues).toContainEqual(diagnostic);
      expect(saved).not.toMatch(
        /private-row-value|secret\.example|admin-only|anon-only/,
      );
      expect(value.deleted).not.toContain('game_sessions');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('参照一覧取得に失敗したparentを削除しない', async () => {
    const value = setup();
    value.observeErrors.add('session_links');
    const result = await cleanupFixture(value.connection, value.journal);
    expect(result.issues).toContainEqual({
      code: 'OBSERVATION_FAILED',
      resource: `game_sessions:${session.id}`,
      reference: { table: 'session_links', column: 'session_id' },
    });
    expect(value.deleted).not.toContain('game_sessions');
    expect(value.deleted).not.toContain('scenarios');
  });
});
