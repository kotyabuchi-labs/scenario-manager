import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ISOLATED_BASE_URL } from '../../e2e/isolatedRuntime';
import legacySetup from './legacySetup';

import type { FullConfig } from '@playwright/test';

vi.mock('../../e2e/fixtures/legacyContext', () => ({
  assertLegacyState: vi.fn(),
  legacyAdmin: vi.fn(async () => undefined),
  legacyContextFromEnvironment: vi.fn(),
}));

const { legacyAdmin, legacyContextFromEnvironment } = await import(
  '../../e2e/fixtures/legacyContext'
);

const RUN_ID = 'a1b2c3d4e5f6';

const useProject = (project: string) => {
  vi.stubEnv('SCENARIO_E2E_RUN_ID', RUN_ID);
  vi.stubEnv('SCENARIO_E2E_LEGACY_PROJECT', project);
  vi.mocked(legacyContextFromEnvironment).mockReturnValue({
    connection: { manifest: { runId: RUN_ID, worktreeRoot: '/repo' } },
    context: { owner: { project } },
  } as unknown as ReturnType<typeof legacyContextFromEnvironment>);
};

const configFor = (project: string, workers: number) =>
  ({
    workers,
    projects: [
      { name: project, retries: 0, use: { baseURL: ISOLATED_BASE_URL } },
    ],
  }) as unknown as FullConfig;

describe('legacySetup の接続先', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it('専用runnerの外から直接流すと、アプリの接続設定を使わず通信前に止める', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
    vi.mocked(legacyContextFromEnvironment).mockReturnValue(undefined);
    await expect(legacySetup(configFor('chromium', 2))).rejects.toThrow(
      'test:e2e:legacy:local',
    );
    expect(legacyAdmin).not.toHaveBeenCalled();
  });
});

describe('legacySetup の worker 数', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    'chromium',
    'mobile-chrome',
  ])('未ログインの構成 %s は worker 2 で流せる', async (project) => {
    useProject(project);
    await expect(legacySetup(configFor(project, 2))).resolves.toBeUndefined();
  });

  it.each([
    'chromium',
    'mobile-chrome',
  ])('未ログインの構成 %s を worker 1 で流すと止める', async (project) => {
    useProject(project);
    await expect(legacySetup(configFor(project, 1))).rejects.toThrow(
      'legacy実行条件と所有環境が一致しません。',
    );
  });

  it.each([
    'chromium-auth',
    'mobile-chrome-auth',
  ])('ログインの構成 %s は worker 1 で流せる', async (project) => {
    useProject(project);
    await expect(legacySetup(configFor(project, 1))).resolves.toBeUndefined();
  });

  it.each([
    'chromium-auth',
    'mobile-chrome-auth',
  ])('ログインの構成 %s を worker 2 で流すと止める', async (project) => {
    useProject(project);
    await expect(legacySetup(configFor(project, 2))).rejects.toThrow(
      'legacy実行条件と所有環境が一致しません。',
    );
  });
});
