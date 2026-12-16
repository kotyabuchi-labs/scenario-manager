import { describe, expect, it } from 'vitest';

import { decideSkip, parseRunState } from './skipCheck';

const state = {
  headSha: 'a'.repeat(40),
  baseSha: 'b'.repeat(40),
  relevantFiles: ['src/components/elements/Button/Button.tsx'],
  triggerPatterns: ['^panda\\.config\\.ts$', '\\.stories\\.[jt]sx?$'],
  complete: true,
};

describe('decideSkip', () => {
  const decide = (changedFiles: string[] | null, baseSha = state.baseSha) =>
    decideSkip({ state, baseSha, changedFiles }).skip;

  it('前回から画面に関わらないファイルしか変わっていなければ省く', () => {
    expect(decide(['README.md', 'scripts/foo.ts'])).toBe(true);
    expect(decide([])).toBe(true);
  });

  it('Story が依存するファイルが変われば省かない', () => {
    expect(
      decide(['README.md', 'src/components/elements/Button/Button.tsx']),
    ).toBe(false);
  });

  it('依存グラフに出ない全件扱いの入力・新しい Story のファイルが変われば省かない', () => {
    expect(decide(['panda.config.ts'])).toBe(false);
    expect(decide(['src/components/elements/New/New.stories.tsx'])).toBe(false);
  });

  it('比較元が変わった・前回の head が履歴に無い・前回の状態が無いときは省かない', () => {
    expect(decide([], 'c'.repeat(40))).toBe(false);
    expect(decide(null)).toBe(false);
    expect(
      decideSkip({ state: null, baseSha: state.baseSha, changedFiles: [] })
        .skip,
    ).toBe(false);
  });
});

it('前回に撮れなかった Story があれば省かない', () => {
  expect(
    decideSkip({
      state: { ...state, complete: false },
      baseSha: state.baseSha,
      changedFiles: [],
    }).skip,
  ).toBe(false);
});

describe('parseRunState', () => {
  it('形の合う状態だけを受け取る', () => {
    expect(parseRunState(state)).toEqual(state);
    expect(parseRunState({ ...state, relevantFiles: [1] })).toBeNull();
    expect(parseRunState({ headSha: 'a' })).toBeNull();
    const { complete: _complete, ...withoutComplete } = state;
    expect(parseRunState(withoutComplete)).toBeNull();
    expect(parseRunState(null)).toBeNull();
    expect(parseRunState('state')).toBeNull();
  });
});
