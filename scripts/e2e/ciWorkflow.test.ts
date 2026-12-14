import { expect, it } from 'vitest';

import { QUALITY_CHECK_NAMES } from './qualityChecks';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(
  join(process.cwd(), '.github/workflows/test.yml'),
  'utf8',
);

it('CIのquality jobは固定の品質検査をすべて1回ずつ流す', () => {
  // 検査を足したのにCIで流さないまま最終ゲートを通すことを防ぐ。
  const matrices = [...workflow.matchAll(/^ {8}check: \[(.*)\]$/gmu)].map(
    ([, list]) =>
      (list ?? '').split(',').map((item) => item.trim().replace(/^'|'$/gu, '')),
  );
  expect(matrices).toEqual([[...QUALITY_CHECK_NAMES]]);
  expect(workflow.match(/qualityCheckCli\.ts/gu)).toHaveLength(1);
});
