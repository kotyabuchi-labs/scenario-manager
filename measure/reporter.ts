import { appendFileSync } from 'node:fs';

import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from 'playwright/types/testReporter';

const out = `test-results/measure/${process.env.MEASURE_OUT}.jsonl`;
const write = (v: unknown) => appendFileSync(out, `${JSON.stringify(v)}\n`);

/** テストと手順ごとの時間を1行ずつ書く。 */
export default class MeasureReporter implements Reporter {
  onBegin() {
    write({ kind: 'begin', at: Date.now() });
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const t0 = result.startTime.getTime();
    const steps: unknown[] = [];
    const walk = (list: TestStep[], depth: number) => {
      for (const s of list) {
        steps.push([
          depth,
          s.category,
          s.title.slice(0, 110),
          s.startTime.getTime() - t0,
          s.duration,
        ]);
        walk(s.steps, depth + 1);
      }
    };
    walk(result.steps, 0);
    write({
      kind: 'test',
      file: test.location.file.split('/').at(-1),
      title: test.title,
      project: test.parent.project()?.name,
      status: result.status,
      worker: result.parallelIndex,
      start: t0,
      duration: result.duration,
      error: result.errors.map((e) => (e.message ?? '').slice(0, 400)),
      steps,
    });
  }

  onEnd(result: FullResult) {
    write({ kind: 'end', at: Date.now(), status: result.status });
  }
}
