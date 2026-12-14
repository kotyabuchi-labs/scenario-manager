import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { DependencyProvenance } from './dependencyProvenance';

const constructors = new Set([
  'array',
  'boolean',
  'enum',
  'instanceof',
  'literal',
  'null',
  'number',
  'object',
  'string',
  'undefined',
  'union',
]);
const modifiers = new Set([
  'catch',
  'default',
  'int',
  'max',
  'min',
  'nonempty',
  'nullable',
  'nullish',
  'optional',
  'pipe',
  'refine',
  'regex',
  'superRefine',
  'transform',
  'trim',
]);
const validationCallbacks = new Set(['refine', 'superRefine', 'transform']);
const classic =
  /\/node_modules\/zod\/v4\/classic\/(?:schemas|external)\.d\.(?:cts|mts|ts)$/u;
const fromClassic = (node: ts.Node) =>
  classic.test(node.getSourceFile().fileName.replaceAll('\\', '/'));

const runtimeZodImport = (declaration: ts.Declaration | undefined) => {
  if (
    !declaration ||
    !ts.isImportSpecifier(declaration) ||
    declaration.isTypeOnly
  )
    return false;
  const clause = declaration.parent.parent;
  const source = clause.parent.moduleSpecifier;
  return (
    !clause.isTypeOnly &&
    (declaration.propertyName ?? declaration.name).text === 'z' &&
    ts.isStringLiteral(source) &&
    (source.text === 'zod' || source.text === 'zod/v4')
  );
};

/** Zodの構築だけを認定し、保存された検証関数を実行するparseは含めない。 */
export const createZodConstructionReader = (
  { checker }: SourceContext,
  index: SourceIndex,
  provenance: DependencyProvenance,
) => {
  const results = new WeakMap<ts.CallExpression, boolean>();
  const namespaces = new WeakMap<ts.Symbol, boolean>();
  const safeNamespace = (identifier: ts.Identifier) => {
    const symbol = checker.getSymbolAtLocation(identifier);
    const declaration = symbol?.declarations?.[0];
    if (!symbol || !declaration || !runtimeZodImport(declaration)) return false;
    const cached = namespaces.get(symbol);
    if (cached !== undefined) return cached;
    const visit = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        !ts.isImportSpecifier(node.parent) &&
        !ts.isQualifiedName(node.parent)
      ) {
        const parent = node.parent;
        const reference = ts.isShorthandPropertyAssignment(parent)
          ? checker.getShorthandAssignmentValueSymbol(parent)
          : checker.getSymbolAtLocation(node);
        if (reference === symbol) {
          let member: ts.Node = node;
          while (
            ts.isPropertyAccessExpression(member.parent) &&
            member.parent.expression === member &&
            !member.parent.questionDotToken
          )
            member = member.parent;
          if (
            member === node ||
            !ts.isCallExpression(member.parent) ||
            member.parent.expression !== member ||
            member.parent.questionDotToken
          )
            return true;
        }
      }
      return ts.forEachChild(node, visit);
    };
    const safe = !visit(identifier.getSourceFile());
    namespaces.set(symbol, safe);
    return safe;
  };

  const prove = (call: ts.CallExpression): boolean => {
    const callee = call.expression;
    if (
      call.questionDotToken ||
      call.arguments.some(ts.isSpreadElement) ||
      !ts.isPropertyAccessExpression(callee) ||
      callee.questionDotToken ||
      !ts.isIdentifier(callee.name)
    )
      return false;
    const name = callee.name.text;
    if (!constructors.has(name) && !modifiers.has(name)) return false;
    const signature = checker.getResolvedSignature(call)?.declaration;
    const declarations = provenance.declarations(callee.name);
    if (
      !signature ||
      declarations.length === 0 ||
      ![signature, ...declarations].every(fromClassic)
    )
      return false;

    if (constructors.has(name)) {
      return (
        ts.isIdentifier(callee.expression) &&
        ts.isFunctionDeclaration(signature) &&
        safeNamespace(callee.expression)
      );
    }

    if (
      !ts.isMethodSignature(signature) ||
      !ts.isInterfaceDeclaration(signature.parent) ||
      !signature.parent.name.text.startsWith('Zod')
    )
      return false;

    const receiver = unwrapExpression(callee.expression);
    if (!ts.isCallExpression(receiver) || !read(receiver)) return false;
    const argument = call.arguments[0];
    if (name === 'pipe') {
      if (!argument || call.arguments.length !== 1) return false;
      const next = unwrapExpression(argument);
      return ts.isCallExpression(next) && read(next);
    }
    if (validationCallbacks.has(name)) {
      return (
        argument !== undefined &&
        (ts.isArrowFunction(argument) ||
          ts.isFunctionExpression(argument) ||
          (ts.isIdentifier(argument) &&
            index.resolveFunction(argument)?.node.getSourceFile() ===
              call.getSourceFile()))
      );
    }
    return true;
  };

  const read = (call: ts.CallExpression) => {
    if (!results.has(call)) results.set(call, prove(call));
    return results.get(call) === true;
  };
  return read;
};
