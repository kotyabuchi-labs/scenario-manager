import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { createReactContextValues } from './reactContextValues';

const react = `
  export interface Context<T> { Provider: unknown; (props: { value: T }): unknown }
  export function createContext<T>(value: T): Context<T>;
  export function useContext<T>(context: Context<T>): T;
`;
const inspect = (extra: Record<string, string> = {}) => {
  const context = createSourceFixture({
    'node_modules/react/index.d.ts': react,
    'src/context.ts': `import { createContext as create } from 'react';
      export const Prompt = create(() => {});
      export type PromptType = typeof Prompt;
    `,
    'src/barrel.ts': `export { Prompt as Renamed } from './context';`,
    'src/consumer.ts': `import { useContext as read } from 'react';
      import { Renamed } from './barrel';
      export const usePrompt = () => read(Renamed);
      export const run = () => { const open = usePrompt(); open(); };
    `,
    'src/provider.tsx': `import { Prompt as Alias } from './context';
      const open = () => {};
      export const Root = () => <Alias value={open}/>;
      export const Other = () => <Alias.Provider value={open}/>;
    `,
    ...extra,
  });
  const lookup = createReactContextValues(context, createSourceIndex(context));
  const consumer = context.files.find(
    ({ path }) => path === 'src/consumer.ts',
  )?.sourceFile;
  if (isNil(consumer)) throw new Error('consumer fixtureがありません。');
  const call = ts.forEachChild(consumer, function find(node: ts.Node):
    | ts.CallExpression
    | undefined {
    if (ts.isCallExpression(node) && node.expression.getText() === 'open')
      return node;
    return ts.forEachChild(node, find);
  });
  if (isNil(call)) throw new Error('呼出fixtureがありません。');
  return lookup.read(call.expression);
};

describe('React Contextの値の出所', () => {
  it('importの別名とre-exportをたどり、両形式のProviderと既定値を集める', () => {
    const result = inspect();
    expect(result?.context.defaultValue.getText()).toBe('() => {}');
    expect(
      result?.context.providers.map(({ opening, value }) => [
        opening.tagName.getText(),
        value?.getText(),
      ]),
    ).toEqual([
      ['Alias', 'open'],
      ['Alias.Provider', 'open'],
    ]);
  });

  it('productの抽出対象へStorybookのProviderを混ぜない', () => {
    const result = inspect({
      'src/prompt.stories.tsx': `import { Prompt } from './context';
        export const Story = () => <Prompt value={() => {}}/>;`,
    });
    expect(result?.context.providers).toHaveLength(2);
  });

  const inspectHook = (hook: string) =>
    inspect({
      'src/consumer.ts': `import { useContext as read } from 'react';
        import { Renamed } from './barrel';
        ${hook}
        export const run = () => { const open = usePrompt(); open(); };
      `,
    });

  it('引数を宣言するフックは引数なしで呼び出しても素通しと認めない', () => {
    expect(inspectHook('const usePrompt = () => read(Renamed);')).toBeDefined();
    expect(
      inspectHook('const usePrompt = (ignored?: string) => read(Renamed);'),
    ).toBeUndefined();
  });

  it('再代入された関数宣言のフックを素通しと認めない', () => {
    const hook = 'function usePrompt() { return read(Renamed); }';
    expect(inspectHook(hook)).toBeDefined();
    expect(inspectHook(`${hook} usePrompt = () => () => {};`)).toBeUndefined();
  });

  it.each([
    'const copied = Prompt;',
    'function receive(value: unknown) {} receive(Prompt);',
    'const stored = { Prompt };',
  ])('別moduleにある未対応の参照も拒否する: %s', (usage) => {
    expect(
      inspect({
        'src/escape.ts': `import { Prompt } from './context'; ${usage}`,
      }),
    ).toBeUndefined();
  });
});
