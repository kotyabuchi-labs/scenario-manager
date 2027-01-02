import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { resolveSurfaceCallbacks } from './callbacks';
import { extractRoutes } from './routes';
import { LINK_BUTTON_PATH } from './surfaceLinkButton';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

import { readFileSync } from 'node:fs';

const linkButton = readFileSync(LINK_BUTTON_PATH, 'utf8');
const canonicalImport =
  "import { LinkButton } from '@/components/elements/link-button';";

const inspect = (source: string, wrapper = linkButton) => {
  const context = createSourceFixture({
    'src/app/page.tsx': source,
    'src/app/scenarios/page.tsx':
      'export default function Scenarios() { return <main />; }',
    [LINK_BUTTON_PATH]: wrapper,
    'src/components/elements/link-button/index.ts':
      'export { LinkButton } from "./LinkButton";',
    'src/styled-system/recipes.ts':
      'export { button } from "../../styled-system/recipes/button";',
    'styled-system/recipes/button.d.ts':
      'export declare const button: unknown;',
    'styled-system/jsx/index.d.ts':
      'export declare function styled(tag: unknown, recipe: unknown): unknown;',
    'src/styled-system/jsx/index.ts':
      "export { styled } from '../../../styled-system/jsx';",
    'node_modules/next/link.d.ts':
      'declare const Link: unknown; export default Link; export type LinkProps<T> = { href: T };',
  });
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const { roots } = productSurfaceRoots(context, index, routes.nodes);
  const { candidates, diagnostics, readProp } = extractSurfaces({
    context,
    index,
    roots,
  });
  const { bindings } = resolveSurfaceCallbacks({
    context,
    index,
    candidates,
    readProp,
    nodes: routes.nodes,
    edges: [],
  });
  return { candidates, diagnostics, bindings };
};

const render = (jsx: string) =>
  `${canonicalImport}
export default function Page() { return ${jsx}; }`;

describe('正規のLinkButtonによるNext Linkへの転送', () => {
  it('実装・barrel・供給側frameを照合しhrefとchildrenの操作を追う', () => {
    const observed = inspect(`${canonicalImport}
const Wrapper = ({href, mark}) => <LinkButton href={href} children={mark} />;
export default function Page() {
  return <Wrapper href="/scenarios" mark={<span id="marker" onClick={choose} />} />;
}`);
    expect(observed.diagnostics).toEqual([]);
    expect(
      observed.candidates.map(({ site }) =>
        site.kind === 'interaction' ? site.event : site.kind,
      ),
    ).toEqual(['navigate', 'click']);
    expect(
      observed.bindings.find(({ branches }) =>
        branches.some(({ resolution }) => resolution.kind === 'resolved'),
      )?.branches[0]?.resolution,
    ).toMatchObject({
      kind: 'resolved',
      targetIds: ['page:src/app/scenarios/page.tsx'],
    });
  });

  it('ページの中の位置（#）が付いたhrefを、そのページへの遷移として追う', () => {
    const { bindings } = inspect(
      render(`<>
        <LinkButton href="/scenarios#reviews">レビュー</LinkButton>
        <LinkButton href="#reviews">同じページの位置</LinkButton>
      </>`),
    );
    expect(
      bindings.map(({ branches }) => branches.map((b) => b.resolution)),
    ).toMatchObject([
      [{ kind: 'resolved', targetIds: ['page:src/app/scenarios/page.tsx'] }],
      [{ kind: 'unresolved' }],
    ]);
  });

  it('動的hrefを固定経路の成功扱いにしない', () => {
    const observed = inspect(render('<LinkButton href={getHref()} />'));
    expect(
      observed.candidates.map(({ site }) =>
        site.kind === 'interaction' ? site.event : site.kind,
      ),
    ).toEqual(['navigate']);
    expect(observed.bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
    });
  });

  it.each([
    '<LinkButton href="/scenarios" as={destination} />',
    '<LinkButton href="/scenarios" asChild={slot} />',
    '<LinkButton href="/scenarios" legacyBehavior={flag} />',
    '<LinkButton href="/scenarios" {...attributes} />',
    '<LinkButton {...attributes} href="/scenarios" />',
    '<LinkButton href="/scenarios" ref={callback} />',
    '<LinkButton href="/scenarios" dangerouslySetInnerHTML={html} />',
  ])('描画先や上書きが未証明の %s は候補にしない', (jsx) => {
    const observed = inspect(render(jsx));
    expect(observed.candidates).toEqual([]);
    expect(observed.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it.each([
    'onClick',
    'onClickCapture',
    'onNavigate',
  ])('%sが遷移を左右する場合は報告を残す', (event) => {
    const observed = inspect(
      render(`<LinkButton href="/scenarios" ${event}={intercept} />`),
    );
    expect(observed.candidates).toEqual([]);
    expect(observed.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNSUPPORTED_EVENT',
    ]);
  });

  it.each([
    [
      '別のstyled',
      "import { styled } from '@/styled-system/jsx';",
      'const styled = (_link: unknown, _recipe: unknown) => () => null;',
    ],
    [
      '型専用のstyled',
      "import { styled } from '@/styled-system/jsx';",
      "import type { styled } from '@/styled-system/jsx';",
    ],
    [
      '別のLink',
      "import Link, { type LinkProps } from 'next/link';",
      'const Link = () => null; type LinkProps<T> = { href: T };',
    ],
    [
      '別のbutton recipe',
      "import { button } from '@/styled-system/recipes';",
      'const button = {};',
    ],
    [
      'StyledLinkの既定描画先が変わる',
      'const StyledLink = styled(Link, button);',
      'const StyledLink = styled(Link, button); Object.assign(StyledLink, { defaultProps: { as: () => null } });',
    ],
    [
      'hrefが別属性で上書きされる',
      "return <StyledLink href={href as StyledLinkProps['href']} {...rest} />;",
      'return <StyledLink href={href} {...rest} href="/other" />;',
    ],
  ])('%sを正規の転送として扱わない', (_, before, after) => {
    expect(linkButton).toContain(before);
    const observed = inspect(
      render('<LinkButton href="/scenarios" />'),
      linkButton.replace(before, after),
    );
    expect(observed.candidates).toEqual([]);
    expect(observed.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it('型専用のLinkButton importに実装を割り当てない', () => {
    const observed = inspect(
      render('<LinkButton href="/scenarios" />').replace(
        'import { LinkButton }',
        'import type { LinkButton }',
      ),
    );
    expect(observed.candidates).toEqual([]);
    expect(observed.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });
});
