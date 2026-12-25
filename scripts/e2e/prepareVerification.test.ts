import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ledgerSchema } from '../../e2e/ledger/schema';
import { readCiFailedCheck } from './ciCheckFailure';
import { discoverySchema } from './discoverySchema';
import { inventoryFixture } from './fixtures/selection';
import { buildInventory } from './inventory';
import {
  prepareVerification,
  prepareVerificationDetails,
} from './prepareVerification';

const mocks = vi.hoisted(() => ({
  capture: vi.fn(),
  compare: vi.fn(),
  ledger: vi.fn(),
  discover: vi.fn(),
  integration: vi.fn(),
  bind: vi.fn(),
  validate: vi.fn(),
  schedule: vi.fn(),
  integrationExpected: vi.fn(),
  read: vi.fn(),
  plan: vi.fn(),
}));
vi.mock('./fingerprint', () => ({
  captureInputs: mocks.capture,
  compareInputs: mocks.compare,
}));
vi.mock('./ledger', () => ({ loadLedger: mocks.ledger }));
vi.mock('./discover', () => ({ discover: mocks.discover }));
vi.mock('./discoverIntegration', () => ({
  discoverIntegration: mocks.integration,
}));
vi.mock('./discoveryBindings', () => ({ bindDiscovery: mocks.bind }));
vi.mock('./requirements', () => ({ validateLedger: mocks.validate }));
vi.mock('./inventory', () => ({
  buildInventory: vi.fn(() => inventoryFixture()),
}));
vi.mock('./source', () => ({
  loadProductAndStorySources: vi.fn(() => [{}, {}]),
}));
vi.mock('./scheduleCheckExpectations', () => ({
  createScheduleExpectations: mocks.schedule,
}));
vi.mock('./integrationExpectations', () => ({
  createIntegrationExpectations: mocks.integrationExpected,
}));
vi.mock('./ledgerArtifacts', () => ({ readArtifact: mocks.read }));
vi.mock('./verificationPlan', async (original) => ({
  ...(await original<typeof import('./verificationPlan')>()),
  createVerificationPlan: mocks.plan,
}));

const gate = () => {
  let release = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};
const fixture = () => {
  const ledger = ledgerSchema.parse({
    schemaVersion: 1,
    profiles: [],
    fixtures: [],
    contracts: [],
    scenarios: [],
    executionGroups: [],
    exceptions: [],
  });
  const plan = { schemaVersion: 1, requirements: [] };
  const empty = (profile: string) =>
    discoverySchema.parse({
      schemaVersion: 1,
      profile,
      errors: [],
      projects: [],
      tests: [],
    });
  const inputs = { digest: 'a'.repeat(64) };
  mocks.capture.mockResolvedValue(inputs);
  mocks.compare.mockReturnValue({ added: [], removed: [], changed: [] });
  mocks.ledger.mockResolvedValue(ledger);
  mocks.discover.mockImplementation(async ({ profile }: { profile: string }) =>
    empty(profile),
  );
  mocks.integration.mockResolvedValue({ discovery: empty('integration') });
  mocks.bind.mockReturnValue({ registrations: [], issues: [] });
  mocks.validate.mockReturnValue({ issues: [] });
  mocks.schedule.mockReturnValue([]);
  mocks.integrationExpected.mockReturnValue([]);
  mocks.read.mockImplementation((_root: string, path: string) =>
    path.endsWith('legacy-tests.generated.json')
      ? JSON.stringify({
          schemaVersion: 1,
          tests: [],
          registered: [],
          setups: [],
          groups: [],
        })
      : undefined,
  );
  mocks.plan.mockReturnValue(plan);
  return { ledger, plan, inputs };
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('verification準備の失敗境界', () => {
  it('同一入力で共通列挙を再利用してもappはruntime configで再列挙する', async () => {
    const { inputs } = fixture();
    const discovery = (profile: string) =>
      discoverySchema.parse({
        schemaVersion: 1,
        profile,
        projects: [],
        tests: [],
        errors: [],
      });
    const integration = {
      schemaVersion: 1 as const,
      runner: {
        name: 'vitest' as const,
        version: '3.2.4' as const,
        project: 'integration' as const,
        pool: 'threads' as const,
        fileParallelism: false as const,
        maxWorkers: 1 as const,
        includeTaskLocation: true as const,
      },
      config: 'vitest.integration.collect.config.ts' as const,
      registrations: [],
      discovery: discovery('integration'),
    };
    // fixtureのfingerprintは既存のcompare mockで検証する。
    const shared = {
      inputs: {
        schemaVersion: 1 as const,
        algorithm: 'sha256' as const,
        root: 'fixture-root',
        rules: 'fixed-input-scope-v1-next16-template-v1' as const,
        files: [],
        digest: inputs.digest,
      },
      collection: {
        inventory: inventoryFixture(),
        isolated: discovery('isolated'),
        storybook: discovery('storybook'),
        integration,
      },
    };
    const result = await prepareVerificationDetails('fixture-root', shared);
    expect(result.discoveries.map(({ profile }) => profile)).toEqual([
      'app',
      'isolated',
      'storybook',
      'integration',
    ]);
    expect(mocks.discover).toHaveBeenCalledExactlyOnceWith({
      root: 'fixture-root',
      profile: 'app',
      config: 'playwright.legacy-local.config.ts',
    });
    expect(mocks.integration).not.toHaveBeenCalled();
    expect(mocks.validate).toHaveBeenCalledOnce();
    expect(mocks.schedule).toHaveBeenCalledOnce();
    expect(mocks.integrationExpected).toHaveBeenCalledOnce();
    expect(mocks.plan).toHaveBeenCalledOnce();
    expect(mocks.compare).toHaveBeenCalledTimes(2);

    mocks.compare.mockReturnValueOnce({
      added: [],
      removed: [],
      changed: ['e2e/spec.ts'],
    });
    await expect(
      prepareVerificationDetails('fixture-root', shared),
    ).rejects.toSatisfy(
      (error) => readCiFailedCheck(error) === 'inputs-changed',
    );
    expect(mocks.discover).toHaveBeenCalledTimes(1);

    // 目録だけを受け取った場合は、抽出を省き、ほかの一覧は列挙する。
    vi.mocked(buildInventory).mockClear();
    mocks.discover.mockClear();
    await prepareVerificationDetails('fixture-root', {
      inputs: shared.inputs,
      collection: { inventory: shared.collection.inventory },
    });
    expect(buildInventory).not.toHaveBeenCalled();
    expect(mocks.discover.mock.calls.map(([{ profile }]) => profile)).toEqual([
      'app',
      'isolated',
      'storybook',
    ]);
    expect(mocks.integration).toHaveBeenCalledOnce();
  });

  it('先行collectorが失敗しても残る全collectorの終了までrejectしない', async () => {
    fixture();
    const pending = gate();
    let integrationFinished = false;
    mocks.discover.mockImplementation(
      async ({ profile }: { profile: string }) => {
        if (profile === 'app') throw new Error('collector failed');
        return discoverySchema.parse({
          schemaVersion: 1,
          profile,
          errors: [],
          projects: [],
          tests: [],
        });
      },
    );
    mocks.integration.mockImplementation(async () => {
      await pending.promise;
      integrationFinished = true;
      throw new Error('later collector failed');
    });
    let settled = false;
    const running = prepareVerification('fixture-root').then(
      () => {
        settled = true;
        return null;
      },
      (error: unknown) => {
        settled = true;
        return error;
      },
    );
    await vi.waitFor(() => expect(mocks.integration).toHaveBeenCalledOnce());
    expect(mocks.discover).toHaveBeenCalledTimes(3);
    expect(settled).toBe(false);
    expect(mocks.plan).not.toHaveBeenCalled();
    pending.release();
    expect(await running).toEqual(new Error('collector failed'));
    expect(integrationFinished).toBe(true);
    expect(mocks.capture).toHaveBeenCalledTimes(1);
  });

  it('台帳読取失敗でも開始済みcollectorを放置しない', async () => {
    fixture();
    const pending = gate();
    mocks.ledger.mockRejectedValue(new Error('ledger failed'));
    mocks.integration.mockImplementation(async () => {
      await pending.promise;
      return { discovery: {} };
    });
    let finished = false;
    const running = prepareVerification('fixture-root').catch(
      (error: unknown) => {
        finished = true;
        return error;
      },
    );
    await vi.waitFor(() => expect(mocks.integration).toHaveBeenCalledOnce());
    expect(finished).toBe(false);
    pending.release();
    expect(await running).toEqual(new Error('ledger failed'));
    expect(mocks.plan).not.toHaveBeenCalled();
  });

  it('全列挙・選択後の入力変化は固定planがあっても拒否する', async () => {
    fixture();
    mocks.compare.mockReturnValue({
      added: [],
      removed: [],
      changed: ['e2e/business.spec.ts'],
    });
    await expect(prepareVerification('fixture-root')).rejects.toThrow(
      '検証入力が変化',
    );
    expect(mocks.capture).toHaveBeenCalledTimes(2);
    expect(mocks.plan).toHaveBeenCalledOnce();
    expect(mocks.capture.mock.invocationCallOrder[1]).toBeGreaterThan(
      mocks.plan.mock.invocationCallOrder[0] ?? Infinity,
    );
    expect(mocks.discover).toHaveBeenCalledWith({
      root: 'fixture-root',
      profile: 'app',
      config: 'playwright.legacy-local.config.ts',
    });
  });

  it.each([
    'bindings',
    'ledger',
    'schedule',
    'integration',
  ])('%s拒否からplanや後続検査へ進まない', async (fault) => {
    fixture();
    if (fault === 'bindings')
      mocks.bind.mockReturnValue({
        registrations: [],
        issues: [{ code: 'BAD' }],
      });
    if (fault === 'ledger')
      mocks.validate.mockReturnValue({ issues: [{ code: 'BAD' }] });
    if (fault === 'schedule')
      mocks.schedule.mockImplementation(() => {
        throw new Error('required8 missing');
      });
    if (fault === 'integration')
      mocks.integrationExpected.mockImplementation(() => {
        throw new Error('required20 missing');
      });
    await expect(prepareVerification('fixture-root')).rejects.toThrow();
    expect(mocks.plan).not.toHaveBeenCalled();
    expect(mocks.capture).toHaveBeenCalledTimes(1);
  });
});
