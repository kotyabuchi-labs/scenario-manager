import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';

const loadConfig = async () => {
  vi.resetModules();
  return (await import('../../next.config')).default;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('専用Next環境のbuildとreadiness契約', () => {
  it('通常buildに専用出力先や所有ヘッダーを混入させない', async () => {
    vi.stubEnv('SCENARIO_E2E_BUILD', undefined);
    vi.stubEnv('SCENARIO_E2E_BUILD_ID', '012345abcdef');
    const config = await loadConfig();
    expect(config.distDir).toBeUndefined();
    expect(config.typescript).toBeUndefined();
    expect(await config.headers?.()).toEqual([]);
  });

  it('型検査を省くE2Eのビルドの対象を、typecheckがすべて検査する', async () => {
    vi.stubEnv('SCENARIO_E2E_BUILD', '1');
    vi.stubEnv('SCENARIO_E2E_BUILD_ID', '012345abcdef');
    expect((await loadConfig()).typescript?.ignoreBuildErrors).toBe(true);
    const root = process.cwd();
    const { config } = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
    const filesOf = (overrides: object) =>
      ts.parseJsonConfigFileContent({ ...config, ...overrides }, ts.sys, root)
        .fileNames;
    const checked = new Set(filesOf({}));
    const built = filesOf({
      include: ['src/**/*.ts', 'src/**/*.tsx', 'next.config.ts'],
      exclude: [],
    });
    expect(built.length).toBeGreaterThan(0);
    expect(built.filter((file) => !checked.has(file))).toEqual([]);
  });

  it('ビルドID別の出力先・型設定・readinessヘッダーを揃える', async () => {
    vi.stubEnv('SCENARIO_E2E_BUILD', '1');
    vi.stubEnv('SCENARIO_E2E_BUILD_ID', '012345abcdef');
    const config = await loadConfig();
    expect(config.distDir).toBe('.next-e2e/build-012345abcdef');
    expect(config.typescript?.tsconfigPath).toBe(
      'test-results/environments/builds/012345abcdef/tsconfig.json',
    );
    expect(await config.headers?.()).toEqual([
      {
        source: '/:path*',
        headers: [{ key: 'x-scenario-e2e-build-id', value: '012345abcdef' }],
      },
    ]);
  });

  it.each([
    undefined,
    '012345abcdef',
  ])('ビルドIDが無ければ共通出力先を使う（run ID %s）', async (runId) => {
    vi.stubEnv('SCENARIO_E2E_BUILD', '1');
    vi.stubEnv('SCENARIO_E2E_BUILD_ID', undefined);
    vi.stubEnv('SCENARIO_E2E_RUN_ID', runId);
    const config = await loadConfig();
    expect(config.distDir).toBe('.next-e2e');
    expect(config.typescript?.tsconfigPath).toBeUndefined();
    expect(await config.headers?.()).toEqual([]);
  });

  it.each([
    '../x',
    '012345ABCDEF',
    '012345abcde',
    '',
  ])('不正なビルドID %j を拒否する', async (buildId) => {
    vi.stubEnv('SCENARIO_E2E_BUILD', '1');
    vi.stubEnv('SCENARIO_E2E_BUILD_ID', buildId);
    await expect(loadConfig()).rejects.toThrow(
      'SCENARIO_E2E_BUILD_IDが不正です。',
    );
  });
});
