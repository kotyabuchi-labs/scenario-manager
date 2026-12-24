import { isNil } from 'ramda';

import { discoverIntegration } from './discoverIntegration';
import { bindDiscovery } from './discoveryBindings';
import { writeFailureLog } from './failureLog';
import {
  createIntegrationExpectations,
  scopeIntegrationLedger,
} from './integrationExpectations';
import { buildInventory } from './inventory';
import { loadLedger } from './ledger';
import { writeArtifact } from './ledgerArtifacts';
import { validateLedger } from './requirements';
import {
  INTEGRATION_FAILURE_LOG,
  INTEGRATION_RECEIPT,
  runIntegrationEnvironment,
} from './runIntegrationCheck';
import { loadSource } from './source';

import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** 全collectorの終了を待ち、台帳・case・標準登録を照合してから専用DBの起動を許可する。 */
export const prepareIntegrationCheck = async (root: string) => {
  const [ledgerResult, collectionResult] = await Promise.allSettled([
    loadLedger(root),
    discoverIntegration({ root }),
  ]);
  if (ledgerResult.status === 'rejected') throw ledgerResult.reason;
  if (collectionResult.status === 'rejected') throw collectionResult.reason;
  const ledger = scopeIntegrationLedger(ledgerResult.value);
  const collection = collectionResult.value;
  const bindings = bindDiscovery(ledger, [collection.discovery]);
  const validation = validateLedger({
    inventory: buildInventory(loadSource(root)),
    ledger,
    registrations: bindings.registrations,
    declaredContracts: ledgerResult.value.contracts,
  });
  if (bindings.issues.length > 0 || validation.issues.length > 0)
    throw new Error('integrationの台帳と登録が一致しません。');
  const expected = createIntegrationExpectations(ledger, collection);
  writeArtifact(
    root,
    'test-results/quality/integration-discovery.json',
    `${JSON.stringify(collection, null, 2)}\n`,
  );
  return expected;
};

/** 手元で流したあと、結果と、原因を追うときに読むファイルを示す。 */
export const describeIntegrationResult = (
  root: string,
  result: { status: string; runId: string | null },
) => {
  const lines = [`統合テスト: ${result.status === 'passed' ? '成功' : '失敗'}`];
  if (!isNil(result.runId)) {
    const workdir = `test-results/environments/run-${result.runId}`;
    lines.push(
      `実行ログ: ${workdir}/integration.private.log`,
      `fixture の記録（後始末の残り）: ${workdir}/fixtures/`,
    );
  }
  if (existsSync(join(root, INTEGRATION_FAILURE_LOG)))
    lines.push(`失敗の原因: ${INTEGRATION_FAILURE_LOG}`);
  return `${lines.join('\n')}\n`;
};

/** 静的preflightの失敗で古い成功receiptを残さず、環境を起動しない。 */
export const runIntegrationCheck = async (root: string) => {
  rmSync(join(root, INTEGRATION_FAILURE_LOG), { force: true });
  writeArtifact(
    root,
    INTEGRATION_RECEIPT,
    `${JSON.stringify({ schemaVersion: 1, stage: 'schedule-integration', status: 'running', phase: 'discovery' })}\n`,
  );
  try {
    return await runIntegrationEnvironment(
      root,
      await prepareIntegrationCheck(root),
    );
  } catch (error) {
    writeFailureLog(root, INTEGRATION_FAILURE_LOG, error);
    const result = {
      status: 'failed',
      phase: 'discovery',
      runId: null,
      evidence: null,
    } as const;
    writeArtifact(
      root,
      INTEGRATION_RECEIPT,
      `${JSON.stringify({ schemaVersion: 1, stage: 'schedule-integration', ...result })}\n`,
    );
    return result;
  }
};

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(resolve(entry)).href) {
  const root = process.cwd();
  const result = await runIntegrationCheck(root);
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.stderr.write(describeIntegrationResult(root, result));
  process.exitCode = result.status === 'passed' ? 0 : 1;
}
