import { isNil } from 'ramda';

import { REQUIREMENTS_DIR } from './criteria';
import { gitObjectFormat, readGitBlobs } from './gitObjects';
import { readGitIndex } from './gitRecords';

import type { RequirementsSource } from './criteria';

/**
 * Git の index にある要件定義書を読み元にする。コミット時の検査で、作業ツリーではなく
 * コミットされる内容を確かめるため（台帳の staged 検査と同じ方針）。
 */
export const stagedRequirementsSource = (root: string): RequirementsSource => {
  const format = gitObjectFormat(root);
  const prefix = `${REQUIREMENTS_DIR}/`;
  const files = new Map(
    readGitIndex(root, format)
      .filter(
        ({ path }) =>
          path.startsWith(prefix) && !path.slice(prefix.length).includes('/'),
      )
      .map(({ path, oid }) => [path, oid]),
  );
  const blobs = readGitBlobs(root, format, [...files.values()]);
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  return {
    names: () => [...files.keys()].map((path) => path.slice(prefix.length)),
    read: (file) => {
      const oid = files.get(file);
      const bytes = isNil(oid) ? undefined : blobs.get(oid);
      if (isNil(bytes)) throw new Error('index に要件定義書がありません');
      return utf8.decode(bytes);
    },
  };
};
