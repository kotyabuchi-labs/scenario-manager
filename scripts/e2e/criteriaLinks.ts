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

const TEST_NAMES = new Set(['it', 'test']);
const SUITE_NAMES = new Set(['describe', 'suite']);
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

const findProperty = (input: ts.Expression | undefined, key: string) => {
  if (isNil(input)) return undefined;
  const object = unwrapExpression(input);
  if (!ts.isObjectLiteralExpression(object)) return undefined;
  return object.properties.find(({ name }) => {
    if (isNil(name)) return false;
    if (ts.isComputedPropertyName(name))
      return (
        ts.isStringLiteralLike(name.expression) && name.expression.text === key
      );
    return (
      (ts.isIdentifier(name) || ts.isStringLiteral(name)) && name.text === key
    );
  });
};

const collectLinks = (
  source: ts.SourceFile,
  call: ts.CallExpression,
  result: CriteriaLinks,
) => {
  const root = callRoot(call.expression);
  if (isNil(root) || (!TEST_NAMES.has(root) && !SUITE_NAMES.has(root))) return;

  const [title, options, body] = call.arguments;
  const meta = findProperty(options, 'meta');
  if (isNil(meta) || !ts.isPropertyAssignment(meta)) return;
  const criteria = findProperty(meta.initializer, 'criteria');
  if (isNil(criteria)) return;

  const location = (node: ts.Node): Location => ({
    file: source.fileName,
    line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
  });
  const report = (node: ts.Node, message: string) => {
    result.problems.push({ ...location(node), message });
  };
  if (!ts.isIdentifier(call.expression) || !TEST_NAMES.has(root)) {
    report(call, 'meta.criteria は修飾なしの it または test に付ける');
    return;
  }
  if (isNil(title) || !ts.isStringLiteral(title)) {
    report(call, 'meta.criteria を付けるテストの名前は文字列リテラルにする');
    return;
  }
  if (isNil(body)) {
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
export const readCriteriaLinks = (root: string): CriteriaLinks => {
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
  return readCriteriaLinksFromFiles(root, [
    ...projects.unit,
    ...projects['unit-dom'],
    ...projects.component,
  ]);
};
