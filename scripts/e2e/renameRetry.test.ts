import { describe, expect, it, vi } from 'vitest';

import { renameReplacingSync } from './renameRetry';

const failure = (code: string) =>
  Object.assign(new Error(`${code}: rename`), { code });

describe('renameReplacingSync', () => {
  it('Windows の一時的な拒否は待ってから再試行し、成功したら止める', () => {
    const rename = vi
      .fn()
      .mockImplementationOnce(() => {
        throw failure('EPERM');
      })
      .mockImplementationOnce(() => {
        throw failure('EBUSY');
      })
      .mockImplementationOnce(() => undefined);
    const sleep = vi.fn();
    renameReplacingSync('a.tmp', 'a', { rename, sleep });
    expect(rename).toHaveBeenCalledTimes(3);
    expect(rename).toHaveBeenLastCalledWith('a.tmp', 'a');
    expect(sleep.mock.calls).toEqual([[10], [20]]);
  });

  it('一時的でない失敗は再試行せずにそのまま投げる', () => {
    const rename = vi.fn(() => {
      throw failure('ENOENT');
    });
    const sleep = vi.fn();
    expect(() => renameReplacingSync('a.tmp', 'a', { rename, sleep })).toThrow(
      'ENOENT',
    );
    expect(rename).toHaveBeenCalledOnce();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('拒否が続けば決めた回数で諦め、最後の失敗を投げる', () => {
    const rename = vi.fn(() => {
      throw failure('EACCES');
    });
    const sleep = vi.fn();
    expect(() => renameReplacingSync('a.tmp', 'a', { rename, sleep })).toThrow(
      'EACCES',
    );
    expect(rename).toHaveBeenCalledTimes(11);
    expect(sleep).toHaveBeenCalledTimes(10);
  });
});
