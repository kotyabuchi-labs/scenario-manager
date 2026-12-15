import { isNil } from 'ramda';
import ts from 'typescript';

import { CRITERIA_ID } from './criteria';
import { unwrapExpression } from './extractors/dependencyProvenance';
import { getTestProjects } from './testClassification';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Location = { file: string; line: number };
type CriteriaLink = Location & { name: string; id: string };
type CriteriaLinkProblem = Location & { message: string };
type CriteriaLinks = { links: CriteriaLink[]; problems: CriteriaLinkProblem[] };

const CRITERIA_TEST_LAYERS = ['unit', 'unit-dom', 'component'] as const;
type CriteriaTestLayer = (typeof CRITERIA_TEST_LAYERS)[number];
type ClassifiedCriteriaLinks = {
  links: (CriteriaLink & { layer: CriteriaTestLayer })[];
  problems: CriteriaLinkProblem[];
};

const TEST_NAMES = new Set(['it', 'test']);
const SUITE_NAMES = new Set(['describe', 'suite']);
const EXCLUDED_SUITE_MODIFIERS = new Set([
  'each',
  'fails',
  'only',
  'runIf',
  'skip',
  'skipIf',
  'todo',
]);
const INVALID_ARRAY = 'meta.criteria は文字列リテラルの配列にする';

// 条件付きやパラメーター化された呼び出しも、修飾の起点までたどる。
const callRoot = (input: ts.Expression): string | undefined => {
  const expression = unwrapExpression(input);
  if (ts.isIdentifier(expression)) return expression.text;
  if (
    ts.isPropertyAccessExpression(expression) ||
    ts.isElementAccessExpression(expression) ||
    ts.isCallExpression(expression)
  )
    return callRoot(expression.expression);
  if (ts.isTaggedTemplateExpression(expression))
    return callRoot(expression.tag);
  return undefined;
};

type PropertyLookup =
  | { property: ts.ObjectLiteralElementLike; spread?: ts.SpreadAssignment }
  | { opaque: ts.Node }
  | undefined;

// インラインの展開先に目的のキーが無いと分かるときは読み飛ばす。
const findProperty = (input: ts.Expression, key: string): PropertyLookup => {
  const object = unwrapExpression(input);
  if (!ts.isObjectLiteralExpression(object)) return { opaque: object };
  let found: PropertyLookup;
  for (const property of object.properties) {
    if (ts.isSpreadAssignment(property)) {
      const nested = findProperty(property.expression, key);
      if (isNil(nested)) continue;
      if ('opaque' in nested || !isNil(found)) return { opaque: property };
      found = { property: nested.property, spread: property };
      continue;
    }
    const name = ts.isComputedPropertyName(property.name)
      ? unwrapExpression(property.name.expression)
      : property.name;
    if (ts.isIdentifier(name) && ts.isComputedPropertyName(property.name))
      return { opaque: property };
    if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) {
      if (name.text !== key) continue;
      if (!isNil(found)) return { opaque: property };
      found = { property };
    } else if (!ts.isNumericLiteral(name)) {
      return { opaque: property };
    }
  }
  return found;
};

const hasExcludedModifier = (input: ts.Expression): boolean => {
  const expression = unwrapExpression(input);
  if (ts.isPropertyAccessExpression(expression))
    return (
      EXCLUDED_SUITE_MODIFIERS.has(expression.name.text) ||
      hasExcludedModifier(expression.expression)
    );
  if (ts.isElementAccessExpression(expression)) {
    const member = unwrapExpression(expression.argumentExpression);
    return (
      (ts.isStringLiteralLike(member) &&
        EXCLUDED_SUITE_MODIFIERS.has(member.text)) ||
      hasExcludedModifier(expression.expression)
    );
  }
  if (ts.isCallExpression(expression))
    return hasExcludedModifier(expression.expression);
  if (ts.isTaggedTemplateExpression(expression))
    return hasExcludedModifier(expression.tag);
  return false;
};

const isInsideExcludedSuite = (call: ts.CallExpression) => {
  for (let node = call.parent; !isNil(node); node = node.parent) {
    if (!ts.isCallExpression(node)) continue;
    const root = callRoot(node.expression);
    if (
      !isNil(root) &&
      SUITE_NAMES.has(root) &&
      hasExcludedModifier(node.expression)
    )
      return true;
  }
  return false;
};

const testOptions = (
  second: ts.Expression | undefined,
  third: ts.Expression | undefined,
) => {
  if (isNil(second)) return undefined;
  const argument = unwrapExpression(second);
  if (ts.isObjectLiteralExpression(argument))
    return { options: argument, body: third };
  // 2引数の関数・識別子は通常のコールバックと区別できない。
  if (isNil(third)) return undefined;
  const last = unwrapExpression(third);
  if (
    ts.isNumericLiteral(last) ||
    (ts.isIdentifier(last) && last.text === 'undefined')
  )
    return undefined;
  if (
    ts.isObjectLiteralExpression(last) ||
    ts.isArrowFunction(argument) ||
    ts.isFunctionExpression(argument)
  )
    return { options: last, body: second };
  return { options: argument, body: third };
};

const collectLinks = (
  source: ts.SourceFile,
  call: ts.CallExpression,
  result: CriteriaLinks,
) => {
  const root = callRoot(call.expression);
  if (isNil(root) || (!TEST_NAMES.has(root) && !SUITE_NAMES.has(root))) return;

  const [title, second, third] = call.arguments;
  const args = testOptions(second, third);
  if (isNil(args)) return;
  const meta = findProperty(args.options, 'meta');
  if (isNil(meta)) return;

  const location = (node: ts.Node): Location => ({
    file: source.fileName,
    line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
  });
  const report = (node: ts.Node, message: string) => {
    result.problems.push({ ...location(node), message });
  };
  if ('opaque' in meta || !ts.isPropertyAssignment(meta.property)) {
    report(
      'opaque' in meta ? meta.opaque : meta.property,
      'meta.criteria の有無を静的に読めない。options と meta はオブジェクトリテラルで書く',
    );
    return;
  }
  const metadata = unwrapExpression(meta.property.initializer);
  if (
    metadata.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(metadata) && metadata.text === 'undefined')
  )
    return;
  const lookup = findProperty(metadata, 'criteria');
  if (isNil(lookup)) return;
  const criteria = 'property' in lookup ? lookup.property : undefined;
  const opaque =
    'opaque' in lookup ? lookup.opaque : (lookup.spread ?? meta.spread);
  if (isNil(criteria) || !isNil(opaque)) {
    report(
      opaque ?? metadata,
      'meta.criteria を静的に読めない。options に直接書く',
    );
    return;
  }
  const isPlainTest = ts.isIdentifier(call.expression) && TEST_NAMES.has(root);
  if (!isPlainTest || isInsideExcludedSuite(call)) {
    const value = ts.isPropertyAssignment(criteria)
      ? criteria.initializer
      : undefined;
    const ids =
      !isNil(value) && ts.isArrayLiteralExpression(value)
        ? value.elements.filter(ts.isStringLiteral).map(({ text }) => text)
        : [];
    const rule = isPlainTest ? '実行対象' : '修飾なし';
    const idsAt = ids.length ? `: ${ids.join(', ')}` : '';
    report(call, `meta.criteria は${rule}の it または test に付ける${idsAt}`);
    return;
  }
  if (isNil(title) || !ts.isStringLiteral(title)) {
    report(call, 'meta.criteria を付けるテストの名前は文字列リテラルにする');
    return;
  }
  if (isNil(args.body)) {
    report(call, 'meta.criteria を付けるテストに実行関数が必要');
    return;
  }
  if (
    !ts.isPropertyAssignment(criteria) ||
    !ts.isArrayLiteralExpression(criteria.initializer)
  ) {
    report(criteria, INVALID_ARRAY);
    return;
  }

  const ids = new Set<string>();
  const problemCount = result.problems.length;
  for (const element of criteria.initializer.elements) {
    if (!ts.isStringLiteral(element)) report(element, INVALID_ARRAY);
    else if (!CRITERIA_ID.test(element.text))
      report(element, `meta.criteria の ID の形式が不正: ${element.text}`);
    else if (ids.has(element.text))
      report(element, `meta.criteria に重複した ID がある: ${element.text}`);
    else ids.add(element.text);
  }
  if (result.problems.length !== problemCount) return;

  const at = location(call);
  for (const id of ids) result.links.push({ ...at, name: title.text, id });
};

/** 指定されたテストファイルを実行せずに読み、criteriaとの対応と問題を返す。 */
export const readCriteriaLinksFromFiles = (
  root: string,
  files: readonly string[],
): CriteriaLinks => {
  const result: CriteriaLinks = { links: [], problems: [] };
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(join(root, file), 'utf8');
    } catch {
      result.problems.push({
        file,
        line: 1,
        message: 'テストファイルを読み込めない',
      });
      continue;
    }
    const source = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node)) collectLinks(source, node, result);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return result;
};

/** src配下を既存のproject分類にかけ、台帳の対象外のテストから対応を収集する。 */
export const readCriteriaLinks = (root: string): ClassifiedCriteriaLinks => {
  let projects: ReturnType<typeof getTestProjects>;
  try {
    projects = getTestProjects(root);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      links: [],
      problems: [
        {
          file: 'src',
          line: 1,
          message: `テストを分類できない: ${reason}`,
        },
      ],
    };
  }
  const layers = CRITERIA_TEST_LAYERS.map((layer) => {
    const result = readCriteriaLinksFromFiles(root, projects[layer]);
    return {
      ...result,
      links: result.links.map((link) => ({ ...link, layer })),
    };
  });
  return {
    links: layers.flatMap(({ links }) => links),
    problems: layers.flatMap(({ problems }) => problems),
  };
};
