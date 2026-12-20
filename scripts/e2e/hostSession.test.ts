import { describe, expect, it } from 'vitest';

import { hostSessionId } from './hostSession';

describe('hostSessionId', () => {
  it('Claude Code のデスクトップアプリが渡したセッション ID を返す', () => {
    expect(
      hostSessionId({ CLAUDE_CODE_HOST_SESSION_ID: 'local_0123-abcd' }),
    ).toBe('local_0123-abcd');
  });

  it.each([
    ['無い', {}],
    ['空文字', { CLAUDE_CODE_HOST_SESSION_ID: '' }],
  ])('環境変数が%sときは null を返す', (_label, env) => {
    expect(hostSessionId(env)).toBeNull();
  });
});
