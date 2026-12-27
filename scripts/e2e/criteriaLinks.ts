import { isNil } from 'ramda';
import ts from 'typescript';

import { id as evidenceId } from '../../e2e/ledger/schema';
import { CRITERIA_REFERENCE } from './criteria';
import { unwrapExpression } from './extractors/dependencyProvenance';
import { getTestProjects } from './testClassification';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Location = { file: string; line: number };
type CriteriaLink = Location & { name: string; id: string };
type CriteriaLinkProblem = Location & { message: string };
type CriteriaLinks = {
  links: CriteriaLink[];
  /** 共通要件の台帳から参照する meta.commonEvidence の ID。 */
  evidence: CriteriaLink[];
  problems: CriteriaLinkProblem[];
};

const CRITERIA_TEST_LAYERS = ['unit', 'unit-dom', 'component'] as const;
type CriteriaTestLayer = (typeof CRITERIA_TEST_LAYERS)[number];
type ClassifiedCriteriaLink = CriteriaLink & { layer: CriteriaTestLayer };
type ClassifiedCriteriaLinks = {
  links: ClassifiedCriteriaLink[];
  evidence: ClassifiedCriteriaLink[];
  problems: CriteriaLinkProblem[];
};

const TEST_NAMES = new Set(['it', 'test']);
const SUITE_NAMES = new Set(['describe', 'suite']);
// 付いていると、流れない・成否が逆になる・ほかのテストを止める options。
const EXCLUDED_OPTIONS = ['skip', 'todo', 'fails', 'only'];
const META_KEYS = [
  {
    key: 'criteria',
    group: 'links',
    isValid: (value: string) => CRITERIA_REFERENCE.test(value),
  },
  {
    key: 'commonEvidence',
    group: 'evidence',
    isValid: (value: string) => evidenceId.safeParse(value).success,
  },
] as const;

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

// 関数の中を除き、そこで処理を抜けうる文か。
const mayExit = (node: ts.Node): boolean =>
  ts.isReturnStatement(node) ||
  ts.isThrowStatement(node) ||
  (!ts.isFunctionLike(node) && (ts.forEachChild(node, mayExit) ?? false));

// 素の describe の直下に並べた呼び出しだけを、必ず流れるとみなす。条件・繰り返し・別名の suite は数えない。
const isAlwaysReached = (call: ts.CallExpression): boolean => {
  const statement = call.parent;
  if (!ts.isExpressionStatement(statement)) return false;
  const block = statement.parent;
  if (ts.isSourceFile(block)) return true;
  if (!ts.isBlock(block)) return false;
  const body = block.parent;
  if (!ts.isArrowFunction(body) && !ts.isFunctionExpression(body)) return false;
  if (
    block.statements.slice(0, block.statements.indexOf(statement)).some(mayExit)
  )
    return false;
  const suite = body.parent;
  return (
    ts.isCallExpression(suite) &&
    suite.arguments.length === 2 &&
    ts.isIdentifier(suite.expression) &&
    SUITE_NAMES.has(suite.expression.text) &&
    isAlwaysReached(suite)
  );
};

/** 本文が実行時に自分を skip しないと読み取れるか。 */
const runsToEnd = (input: ts.Expression) => {
  const body = unwrapExpression(input);
  if (!ts.isArrowFunction(body) && !ts.isFunctionExpression(body)) return false;
  const context = body.parameters[0]?.name;
  if (isNil(context)) return true;
  if (!ts.isIdentifier(context))
    return (
      ts.isObjectBindingPattern(context) &&
      context.elements.every(
        ({ dotDotDotToken, name, propertyName }) =>
          isNil(dotDotDotToken) && (propertyName ?? name).getText() !== 'skip',
      )
    );
  // context をほかへ渡す・分解する書き方は、その先で skip しないと言えない。
  const usesSkip = (node: ts.Node): boolean =>
    ts.isIdentifier(node) && node.text === context.text
      ? !(
          ts.isPropertyAccessExpression(node.parent) &&
          (node.parent.name === node || node.parent.name.text !== 'skip')
        )
      : (ts.forEachChild(node, usesSkip) ?? false);
  return !usesSkip(body.body);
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
  const reportOpaque = (node: ts.Node) =>
    report(
      node,
      'meta を静的に読めない。options と meta はオブジェクトリテラルで直接書く',
    );
  if ('opaque' in meta || !ts.isPropertyAssignment(meta.property)) {
    reportOpaque('opaque' in meta ? meta.opaque : meta.property);
    return;
  }
  const metadata = unwrapExpression(meta.property.initializer);
  if (
    metadata.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(metadata) && metadata.text === 'undefined')
  )
    return;

  const isPlainTest = ts.isIdentifier(call.expression) && TEST_NAMES.has(root);
  const isExecuted =
    isAlwaysReached(call) &&
    EXCLUDED_OPTIONS.every((key) => isNil(findProperty(args.options, key)));
  for (const { key, group, isValid } of META_KEYS) {
    const lookup = findProperty(metadata, key);
    if (isNil(lookup)) continue;
    const opaque =
      'opaque' in lookup ? lookup.opaque : (lookup.spread ?? meta.spread);
    if ('opaque' in lookup || !isNil(opaque)) {
      reportOpaque(opaque ?? metadata);
      return;
    }
    const { property } = lookup;
    const label = `meta.${key}`;
    const invalidArray = `${label} は文字列リテラルの配列にする`;
    const value =
      ts.isPropertyAssignment(property) &&
      ts.isArrayLiteralExpression(property.initializer)
        ? property.initializer
        : undefined;
    if (!isPlainTest || !isExecuted) {
      const ids = value?.elements
        .filter(ts.isStringLiteral)
        .map(({ text }) => text);
      const rule = isPlainTest ? '実行対象' : '修飾なし';
      const idsAt = ids?.length ? `: ${ids.join(', ')}` : '';
      report(call, `${label} は${rule}の it または test に付ける${idsAt}`);
      continue;
    }
    if (isNil(title) || !ts.isStringLiteral(title)) {
      report(call, `${label} を付けるテストの名前は文字列リテラルにする`);
      continue;
    }
    if (isNil(args.body)) {
      report(call, `${label} を付けるテストに実行関数が必要`);
      continue;
    }
    if (!runsToEnd(args.body)) {
      report(
        call,
        `${label} を付けるテストは、途中で skip しない関数を直接書く`,
      );
      continue;
    }
    if (isNil(value)) {
      report(property, invalidArray);
      continue;
    }

    const ids = new Set<string>();
    const problemCount = result.problems.length;
    for (const element of value.elements) {
      if (!ts.isStringLiteral(element)) report(element, invalidArray);
      else if (!isValid(element.text))
        report(element, `${label} の ID の形式が不正: ${element.text}`);
      else if (ids.has(element.text))
        report(element, `${label} に重複した ID がある: ${element.text}`);
      else ids.add(element.text);
    }
    if (result.problems.length !== problemCount) continue;

    const at = location(call);
    for (const id of ids) result[group].push({ ...at, name: title.text, id });
  }
};

/** 指定されたテストファイルを実行せずに読み、criteria・共通要件の証拠との対応と問題を返す。 */
export const readCriteriaLinksFromFiles = (
  root: string,
  files: readonly string[],
): CriteriaLinks => {
  const result: CriteriaLinks = { links: [], evidence: [], problems: [] };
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
      evidence: [],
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
    const { links, evidence, problems } = readCriteriaLinksFromFiles(
      root,
      projects[layer],
    );
    return {
      links: links.map((link) => ({ ...link, layer })),
      evidence: evidence.map((link) => ({ ...link, layer })),
      problems,
    };
  });
  return {
    links: layers.flatMap(({ links }) => links),
    evidence: layers.flatMap(({ evidence }) => evidence),
    problems: layers.flatMap(({ problems }) => problems),
  };
};
