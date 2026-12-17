import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { findLoopbackConnectionFailures } from './loopbackConnectionFailures';

const consoleEvent = (text: string, url: string) =>
  JSON.stringify({
    type: 'console',
    messageType: 'error',
    text,
    args: [],
    location: { url, lineNumber: 0, columnNumber: 0 },
  });

const traceZip = (files: Record<string, string>) =>
  zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, body]) => [name, strToU8(body)]),
    ),
  );

describe('findLoopbackConnectionFailures', () => {
  it('ループバックのアプリへの接続失敗を、traceのconsoleから拾う', () => {
    const zip = traceZip({
      '0-trace.trace': [
        JSON.stringify({ type: 'context-options' }),
        consoleEvent(
          'Failed to load resource: net::ERR_CONNECTION_FAILED',
          'http://127.0.0.1:23100/_next/static/chunks/a.js',
        ),
      ].join('\n'),
    });

    expect(findLoopbackConnectionFailures(zip)).toEqual([
      {
        error: 'net::ERR_CONNECTION_FAILED',
        url: 'http://127.0.0.1:23100/_next/static/chunks/a.js',
      },
    ]);
  });

  it('複数のpageのtraceと、localhostへの接続失敗も拾う', () => {
    const zip = traceZip({
      '0-trace.trace': consoleEvent(
        'Failed to load resource: net::ERR_CONNECTION_RESET',
        'http://localhost:3100/scenarios',
      ),
      '1-trace.trace': consoleEvent(
        'Failed to load resource: net::ERR_EMPTY_RESPONSE',
        'http://127.0.0.1:23100/api/scenarios/search',
      ),
    });

    expect(findLoopbackConnectionFailures(zip)).toEqual([
      {
        error: 'net::ERR_CONNECTION_RESET',
        url: 'http://localhost:3100/scenarios',
      },
      {
        error: 'net::ERR_EMPTY_RESPONSE',
        url: 'http://127.0.0.1:23100/api/scenarios/search',
      },
    ]);
  });

  it('外部ホストへの失敗と、中断（ERR_ABORTED）は拾わない', () => {
    const zip = traceZip({
      '0-trace.trace': [
        consoleEvent(
          'Failed to load resource: net::ERR_CONNECTION_FAILED',
          'https://example.com/a.js',
        ),
        consoleEvent(
          'Failed to load resource: net::ERR_ABORTED',
          'http://127.0.0.1:23100/scenarios',
        ),
        consoleEvent(
          'Failed to load resource: the server responded with a status of 500',
          'http://127.0.0.1:23100/api/x',
        ),
      ].join('\n'),
    });

    expect(findLoopbackConnectionFailures(zip)).toEqual([]);
  });

  it('test.traceやnetworkのファイルは読まない', () => {
    const line = consoleEvent(
      'Failed to load resource: net::ERR_CONNECTION_FAILED',
      'http://127.0.0.1:23100/a.js',
    );
    const zip = traceZip({ 'test.trace': line, '0-trace.network': line });

    expect(findLoopbackConnectionFailures(zip)).toEqual([]);
  });
});
