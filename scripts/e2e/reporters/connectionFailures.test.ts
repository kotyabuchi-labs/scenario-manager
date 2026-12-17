import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ConnectionFailuresReporter from './connectionFailures';

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { TestCase, TestResult } from 'playwright/types/testReporter';

const roots: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});

const writeTrace = async (url: string) => {
  const root = await mkdtemp(join(tmpdir(), 'connection-failures-'));
  roots.push(root);
  const path = join(root, 'trace.zip');
  const line = JSON.stringify({
    type: 'console',
    messageType: 'error',
    text: 'Failed to load resource: net::ERR_CONNECTION_FAILED',
    location: { url },
  });
  await writeFile(path, zipSync({ '0-trace.trace': strToU8(line) }));
  return path;
};

const testCase = (title: string) =>
  ({
    titlePath: () => ['', 'chromium', 'e2e/scenarios/filter.spec.ts', title],
    location: { file: 'e2e/scenarios/filter.spec.ts', line: 345, column: 3 },
  }) as unknown as TestCase;

const result = (status: TestResult['status'], tracePath?: string) =>
  ({
    status,
    attachments: tracePath
      ? [{ name: 'trace', contentType: 'application/zip', path: tracePath }]
      : [],
  }) as unknown as TestResult;

const captureStdout = () => {
  const chunks: string[] = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  return chunks;
};

describe('ConnectionFailuresReporter', () => {
  it('失敗したテストのtraceに接続失敗があれば、終わりにまとめて表示する', async () => {
    const trace = await writeTrace('http://127.0.0.1:23100/_next/a.js');
    const reporter = new ConnectionFailuresReporter();
    reporter.onTestEnd(testCase('検索する'), result('failed', trace));
    const output = captureStdout();
    reporter.onEnd();

    const text = output.join('');
    expect(text).toContain('1件のテスト');
    expect(text).toContain(
      'chromium › e2e/scenarios/filter.spec.ts › 検索する',
    );
    expect(text).toContain(
      'net::ERR_CONNECTION_FAILED http://127.0.0.1:23100/_next/a.js',
    );
  });

  it('時間切れで終わったテストのtraceも調べる', async () => {
    const trace = await writeTrace('http://127.0.0.1:23100/_next/a.js');
    const reporter = new ConnectionFailuresReporter();
    reporter.onTestEnd(testCase('検索する'), result('timedOut', trace));
    const output = captureStdout();
    reporter.onEnd();

    expect(output.join('')).toContain('1件のテスト');
  });

  it('通ったテストや、接続失敗の無い失敗では何も表示しない', async () => {
    const trace = await writeTrace('https://example.com/a.js');
    const passed = await writeTrace('http://127.0.0.1:23100/_next/a.js');
    const reporter = new ConnectionFailuresReporter();
    reporter.onTestEnd(testCase('外部'), result('failed', trace));
    reporter.onTestEnd(testCase('通過'), result('passed', passed));
    reporter.onTestEnd(testCase('traceなし'), result('failed'));
    const output = captureStdout();
    reporter.onEnd();

    expect(output).toEqual([]);
  });

  it('traceを読めなくても、テストの結果を変えずに読めなかったことを表示する', async () => {
    const reporter = new ConnectionFailuresReporter();
    reporter.onTestEnd(
      testCase('検索する'),
      result('failed', join(tmpdir(), 'missing-trace-for-test.zip')),
    );
    const output = captureStdout();
    reporter.onEnd();

    expect(output.join('')).toContain('traceを読めませんでした');
  });
});
