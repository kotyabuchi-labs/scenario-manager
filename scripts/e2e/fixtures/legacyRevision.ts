import { legacyManifestSchema } from '../legacy';
import { legacyExecutionSchema } from '../legacyExecutionSchema';
import { readRevisionFile } from '../trustedRevision';

const PRE_REDESIGN = 'e9427ba2fb1fbeb8ead90970d45bd24c47bf9fa0';

// 348件と18件の初期置換は履歴fixture。現行台帳が増えても同じ組合せを検査する。
export const readLegacyRevisionFixture = (root = process.cwd()) => {
  const read = (filename: string): unknown => {
    const text = readRevisionFile(root, PRE_REDESIGN, `e2e/ledger/${filename}`);
    if (text === undefined)
      throw new Error(`刷新前の履歴fixtureがありません: ${filename}`);
    return JSON.parse(text);
  };
  return {
    legacy: legacyManifestSchema.parse(read('legacy-tests.generated.json')),
    execution: legacyExecutionSchema.parse(read('legacy-execution.json')),
  };
};
