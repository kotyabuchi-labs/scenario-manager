import { isEmpty, isNil } from 'ramda';

import {
  findLoopbackConnectionFailures,
  type LoopbackConnectionFailure,
} from '../loopbackConnectionFailures';

import { readFileSync } from 'node:fs';

import type {
  Reporter,
  TestCase,
  TestResult,
} from 'playwright/types/testReporter';

type FailedTest = { title: string; failures: LoopbackConnectionFailure[] };

const PASSING_STATUSES: ReadonlySet<TestResult['status']> = new Set([
  'passed',
  'skipped',
]);

const readFailures = (path: string) => {
  try {
    return findLoopbackConnectionFailures(readFileSync(path));
  } catch {
    return undefined;
  }
};

/**
 * 失敗したテストの trace に、ブラウザーからアプリ（ループバック）への接続失敗があれば表示する。
 * JS のチャンクが1本読めないだけでもハイドレーションが終わらず、画面の時間切れに見えるため、
 * アプリの不具合と環境の通信の問題を切り分けられるようにする。テストの結果は変えない。
 */
export default class ConnectionFailuresReporter implements Reporter {
  private readonly failedTests: FailedTest[] = [];
  private readonly unreadableTests: string[] = [];

  onTestEnd(test: TestCase, result: TestResult): void {
    if (PASSING_STATUSES.has(result.status)) return;
    const trace = result.attachments.find(
      (attachment) => attachment.name === 'trace',
    );
    if (isNil(trace?.path)) return;
    const title = test
      .titlePath()
      .filter((part) => !isEmpty(part))
      .join(' › ');
    const failures = readFailures(trace.path);
    if (isNil(failures)) this.unreadableTests.push(title);
    else if (!isEmpty(failures)) this.failedTests.push({ title, failures });
  }

  onEnd(): void {
    const lines: string[] = [];
    if (!isEmpty(this.failedTests)) {
      lines.push(
        `接続失敗: ${this.failedTests.length}件のテストで、ブラウザーからアプリへの接続が失敗していました。`,
        '  アプリまで要求が届いていません。画面の時間切れなどは、この失敗の結果の可能性が高いです。',
        '  PC の通信（セキュリティソフトの通信フィルターなど）を疑ってください。',
      );
      for (const { title, failures } of this.failedTests) {
        lines.push(`  ${title}`);
        for (const { error, url } of failures)
          lines.push(`    ${error} ${url}`);
      }
    }
    for (const title of this.unreadableTests)
      lines.push(`接続失敗の確認: traceを読めませんでした: ${title}`);
    if (!isEmpty(lines)) process.stdout.write(`\n${lines.join('\n')}\n`);
  }

  printsToStdio(): boolean {
    return false;
  }
}
