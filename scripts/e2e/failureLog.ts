import { isNil } from 'ramda';

import { writeArtifact } from './ledgerArtifacts';

const MAX_DEPTH = 5;

const describe = (error: unknown, label: string, depth: number): string[] => {
  const head = label === '' ? [] : ['', `--- ${label} ---`];
  if (!(error instanceof Error)) return [...head, String(error)];
  const lines = [...head, error.stack ?? `${error.name}: ${error.message}`];
  if (depth >= MAX_DEPTH) return lines;
  // まとめて投げられた失敗（AggregateError）は、中の失敗を1つずつ残す
  if (error instanceof AggregateError)
    error.errors.forEach((inner: unknown, index) => {
      lines.push(
        ...describe(
          inner,
          `${label === '' ? '' : `${label} / `}error ${index + 1}`,
          depth + 1,
        ),
      );
    });
  if (!isNil(error.cause))
    lines.push(
      ...describe(
        error.cause,
        `${label === '' ? '' : `${label} / `}cause`,
        depth + 1,
      ),
    );
  return lines;
};

/** 例外を、種類・メッセージ・スタックと、原因の連鎖・まとめられた失敗を含む文字列にする。 */
export const formatFailure = (error: unknown) =>
  `${describe(error, '', 0).join('\n')}\n`;

/**
 * 失敗の原因を、外に出す受領記録とは別のファイルに残す。
 * 書き出しに失敗しても、元の失敗の扱いは変えない。
 */
export const writeFailureLog = (
  root: string | undefined,
  file: string,
  error: unknown,
) => {
  if (isNil(root)) return;
  try {
    writeArtifact(root, file, formatFailure(error));
  } catch {
    // 原因の記録は補助。記録できなくても検証の結果を変えない。
  }
};
