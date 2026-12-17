import { isNil } from 'ramda';
import ts from 'typescript';

import { createHash } from 'node:crypto';

import type { DiagnosticAnchor } from './inventorySchema';
import type { SourceIndex } from './sourceIndex';

type CanonicalSyntax = [ts.SyntaxKind, string | CanonicalSyntax[]];
type OmitIdentifier = (node: ts.Identifier) => boolean;

/** 値の参照と束縛名を判定し、プロパティ名や型名は保持する。 */
const isValueIdentifier = (node: ts.Identifier) => {
  const parent = node.parent;
  if (isNil(parent)) return false;
  if (
    ts.isPropertyAssignment(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isEnumMember(parent)
  )
    return parent.initializer === node;
  if (ts.isShorthandPropertyAssignment(parent))
    return parent.objectAssignmentInitializer === node;
  if (ts.isBindingElement(parent)) {
    return (
      parent.initializer === node ||
      (parent.name === node &&
        (!ts.isObjectBindingPattern(parent.parent) ||
          !isNil(parent.propertyName) ||
          !isNil(parent.dotDotDotToken)))
    );
  }
  if (ts.isImportSpecifier(parent) || ts.isImportEqualsDeclaration(parent))
    return parent.name === node;
  if ('expression' in parent && parent.expression === node) {
    // 修飾名をたどり、継承節の型参照とクラスの基底値を区別する。
    let reference: ts.Node = parent;
    while (ts.isPropertyAccessExpression(reference))
      reference = reference.parent;
    if (!ts.isExpressionWithTypeArguments(reference)) return true;
    const clause = reference.parent;
    return (
      !ts.isHeritageClause(clause) ||
      (clause.token === ts.SyntaxKind.ExtendsKeyword &&
        (ts.isClassDeclaration(clause.parent) ||
          ts.isClassExpression(clause.parent)))
    );
  }

  switch (parent.kind) {
    case ts.SyntaxKind.ArrayLiteralExpression:
    case ts.SyntaxKind.ArrowFunction:
    case ts.SyntaxKind.BinaryExpression:
    case ts.SyntaxKind.CallExpression:
    case ts.SyntaxKind.ConditionalExpression:
    case ts.SyntaxKind.ElementAccessExpression:
    case ts.SyntaxKind.ForInStatement:
    case ts.SyntaxKind.ForOfStatement:
    case ts.SyntaxKind.ForStatement:
    case ts.SyntaxKind.FunctionDeclaration:
    case ts.SyntaxKind.FunctionExpression:
    case ts.SyntaxKind.ImportClause:
    case ts.SyntaxKind.JsxClosingElement:
    case ts.SyntaxKind.JsxOpeningElement:
    case ts.SyntaxKind.JsxSelfClosingElement:
    case ts.SyntaxKind.NamespaceImport:
    case ts.SyntaxKind.NewExpression:
    case ts.SyntaxKind.Parameter:
    case ts.SyntaxKind.PostfixUnaryExpression:
    case ts.SyntaxKind.PrefixUnaryExpression:
    case ts.SyntaxKind.TaggedTemplateExpression:
    case ts.SyntaxKind.VariableDeclaration:
      return true;
    default:
      return false;
  }
};

/** 抽出対象のソースだけに宣言がある値の識別子を、ノードごとに判定する。 */
export const createOmitIdentifier = (index: SourceIndex): OmitIdentifier => {
  const decisions = new WeakMap<ts.Identifier, boolean>();
  const isLocalValue = (node: ts.Identifier) => {
    if (!isValueIdentifier(node)) return false;
    const symbol = index.checker.getSymbolAtLocation(node);
    if (isNil(symbol)) return false;
    const target =
      symbol.flags & ts.SymbolFlags.Alias
        ? index.checker.getAliasedSymbol(symbol)
        : symbol;
    const declarations = target.declarations ?? [];
    return (
      declarations.length > 0 &&
      declarations.every((declaration) => {
        const path = index.filePath(declaration);
        return (
          !isNil(path) &&
          !path.startsWith('styled-system/') &&
          !path.split('/').includes('node_modules')
        );
      })
    );
  };
  return (node) => {
    const cached = decisions.get(node);
    if (!isNil(cached)) return cached;
    const omit = isLocalValue(node);
    decisions.set(node, omit);
    return omit;
  };
};

/** ASTの構造とトークン値を保ち、整形差と指定された識別子の文字列を除く。 */
const canonicalSyntax = (
  node: ts.Node,
  omitIdentifier: OmitIdentifier | undefined,
): CanonicalSyntax => {
  if (ts.isTemplateLiteralToken(node))
    return [node.kind, node.rawText ?? node.text];
  if (ts.isIdentifier(node))
    return [node.kind, omitIdentifier?.(node) ? '' : node.text];
  if (
    ts.isLiteralExpression(node) ||
    ts.isPrivateIdentifier(node) ||
    ts.isJsxText(node)
  )
    return [node.kind, node.text];
  return [
    node.kind,
    node
      .getChildren(node.getSourceFile())
      .filter((child) => {
        if (ts.isJSDoc(child)) return false;
        if (
          child.kind >= ts.SyntaxKind.FirstTriviaToken &&
          child.kind <= ts.SyntaxKind.LastTriviaToken
        )
          return false;
        // 配列の穴はOmittedExpressionとして残す。comma演算子は除去しない。
        if (
          node.kind !== ts.SyntaxKind.BinaryExpression &&
          child.kind === ts.SyntaxKind.CommaToken
        )
          return false;
        // forの各節はセミコロンの位置が意味を持つため保持する。
        return (
          node.kind === ts.SyntaxKind.ForStatement ||
          child.kind !== ts.SyntaxKind.SemicolonToken
        );
      })
      .map((child) => canonicalSyntax(child, omitIdentifier)),
  ];
};

/** 行・コメント・整形に依存せず、callee・引数・import先を含む診断対象をハッシュ化する。 */
export const diagnosticSyntaxHash = (
  node: ts.Node,
  omitIdentifier?: OmitIdentifier,
) =>
  createHash('sha256')
    .update(JSON.stringify(canonicalSyntax(node, omitIdentifier)))
    .digest('hex');

/** source順の診断通知へ安定anchorを付与し、同じnode/codeの再通知では連番を消費しない。 */
export const createDiagnosticAnchors = (index: SourceIndex) => {
  const omitIdentifier = createOmitIdentifier(index);
  const anchors = new WeakMap<ts.Node, Map<string, DiagnosticAnchor>>();
  const occurrences = new Map<string, number>();
  const ownerId = (node: ts.Node) => {
    // 未登録の匿名関数を越えて、最寄りの安定した関数IDを探す。
    for (
      let current: ts.Node | undefined = node;
      !isNil(current);
      current = current.parent
    ) {
      const record = index.getFunction(current);
      if (!isNil(record)) return record.id;
    }
    const id = index.moduleId(node);
    if (isNil(id))
      throw new Error('抽出対象外のsourceへ診断anchorは付与できません。');
    return id;
  };
  return (node: ts.Node, code: string): DiagnosticAnchor => {
    const previous = anchors.get(node)?.get(code);
    if (!isNil(previous)) return previous;
    const owner = ownerId(node);
    const syntaxHash = diagnosticSyntaxHash(node, omitIdentifier);
    const key = JSON.stringify([owner, code, syntaxHash]);
    const occurrence = occurrences.get(key) ?? 0;
    const anchor = { ownerId: owner, syntaxHash, occurrence };
    occurrences.set(key, occurrence + 1);
    const byCode = anchors.get(node) ?? new Map<string, DiagnosticAnchor>();
    byCode.set(code, anchor);
    anchors.set(node, byCode);
    return anchor;
  };
};
