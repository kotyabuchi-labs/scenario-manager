import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const SAVE = 'action:src/app/actions.ts#save';

const inspect = (page: string, extra: Record<string, string> = {}) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': page,
      'src/app/actions.ts': "'use server'; export async function save() {}",
      'src/components/card.tsx': `
        import { ark } from '@ark-ui/react';
        import { styled } from '@/styled-system/jsx';
        import { card } from '@/styled-system/recipes';
        export const Card = styled(ark.div, card);
        Card.displayName = 'Card';`,
      'src/styled-system/jsx/index.ts':
        "export { styled } from '../../../styled-system/jsx';",
      'src/styled-system/recipes.ts':
        "export { card } from '../../styled-system/recipes/card';",
      'styled-system/recipes/card.d.ts': 'export declare const card: unknown;',
      'styled-system/jsx/index.d.ts':
        'export declare function styled(tag: unknown, recipe?: unknown): any;',
      'node_modules/@ark-ui/react/index.d.ts':
        'export declare const ark: { div: unknown; textarea: unknown; section: unknown };',
      ...extra,
    }),
  ).surfaceAnalysis;

const resolved = (result: ReturnType<typeof inspect>) =>
  result.bindings.map(({ siteId, branches }) => ({
    tag: result.sites.find(({ id }) => id === siteId)?.tag,
    result: branches[0]?.resolution,
  }));

describe('PandaCSSのstyledでArkの要素を包んだ部品', () => {
  it('asChildの有無にかかわらず、渡した操作と子の操作を追跡する', () => {
    const result = inspect(`
      import { Card } from '@/components/card';
      import { save } from './actions';
      export default function Page() {
        return <>
          <Card asChild><section><button onClick={save}/></section></Card>
          <Card onClick={save}>本文</Card>
        </>;
      }`);
    expect(result.diagnostics).toEqual([]);
    expect(resolved(result)).toEqual([
      {
        tag: 'intrinsic:button',
        result: { kind: 'resolved', targetIds: [SAVE] },
      },
      {
        tag: 'styled:src/components/card.tsx#Card',
        result: { kind: 'resolved', targetIds: [SAVE] },
      },
    ]);
  });

  it('文字列の要素名を包んだ部品とarkの要素を直接書いた要素を、その要素として扱う', () => {
    const result = inspect(`
      import { ark } from '@ark-ui/react';
      import { styled } from '@/styled-system/jsx';
      import { save } from './actions';
      const Area = styled('textarea');
      export default function Page() {
        return <><Area onChange={save}/><ark.section onClick={save}/></>;
      }`);
    expect(result.diagnostics).toEqual([]);
    expect(resolved(result).map(({ result }) => result)).toEqual([
      { kind: 'resolved', targetIds: [SAVE] },
      { kind: 'resolved', targetIds: [SAVE] },
    ]);
  });

  it.each([
    [
      '生成物でないstyled',
      `const styled = (tag: unknown) => tag as any;
       import { ark } from '@ark-ui/react';
       const Box = styled(ark.div);`,
    ],
    [
      'Arkでない部品を包む',
      `import { styled } from '@/styled-system/jsx';
       const Inner = () => null;
       const Box = styled(Inner);`,
    ],
    [
      '既定のpropsを書き換える',
      `import { ark } from '@ark-ui/react';
       import { styled } from '@/styled-system/jsx';
       const Box = styled(ark.div);
       Box.defaultProps = {};`,
    ],
  ])('%sときは要素として認定しない', (_name, declaration) => {
    const result = inspect(`
      import { save } from './actions';
      ${declaration}
      export default function Page() { return <Box><button onClick={save}/></Box>; }`);
    expect(result.bindings).toEqual([]);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_UNRESOLVED_COMPONENT',
    );
  });
});
