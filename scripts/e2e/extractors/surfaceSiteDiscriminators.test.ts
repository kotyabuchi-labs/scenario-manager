import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSiteDiscriminators } from './surfaceSiteDiscriminators';

const openings = (source: string) => {
  const file = ts.createSourceFile(
    'page.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: ts.JsxOpeningLikeElement[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningLikeElement(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

describe('構文から決める site の区別', () => {
  it('操作のsiteは、イベントの属性かspreadを持つ双子で組にする', () => {
    const nodes = openings(
      'export const Page = () => <><Action {...extra}/><Action onClick={first}/><Action onClick={second}/><Action type="submit"/></>;',
    );
    const discriminatorOf = createSiteDiscriminators(() => undefined);
    expect(nodes.map((node) => discriminatorOf(node, 'onClick'))).toEqual([
      'nth:0',
      'nth:1',
      'nth:2',
      undefined,
    ]);
    expect(nodes.map((node) => discriminatorOf(node))).toEqual([
      'nth:0',
      'nth:1',
      'nth:2',
      'nth:3',
    ]);
  });
});
