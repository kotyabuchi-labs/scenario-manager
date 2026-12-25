import {
  REQUIREMENTS_DIR,
  readRequirementsFrom,
  workingTreeRequirementsSource,
} from './criteria';
import { stagedRequirementsSource } from './criteriaStaged';

import { basename } from 'node:path';

// --staged は index の内容を検査する（コミット時の hook 用）。既定は作業ツリー。
const args = process.argv.slice(2);
const isStaged = args.includes('--staged');
const targets = new Set(
  args.filter((arg) => arg !== '--staged').map((file) => basename(file)),
);
const root = process.cwd();
const { files, problems } = readRequirementsFrom(
  isStaged
    ? stagedRequirementsSource(root)
    : workingTreeRequirementsSource(root),
);
const shown = files.filter(
  ({ file }) => targets.size === 0 || targets.has(basename(file)),
);

for (const { file, legacy, criteriaCount, decisionCount, counts } of shown) {
  const name = basename(file);
  if (legacy) {
    process.stdout.write(
      `- ${name}: 旧形式（ブロックなし）のため読み飛ばした\n`,
    );
    continue;
  }
  const summary = [...counts].map(([key, n]) => `${key}=${n}`).join(' ');
  process.stdout.write(
    `- ${name}: criteria ${criteriaCount} 件・decisions ${decisionCount} 件（${summary}）\n`,
  );
}

const messages = problems
  .filter(
    ({ file }) =>
      targets.size === 0 ||
      file === REQUIREMENTS_DIR ||
      targets.has(basename(file)),
  )
  .map(({ file, line, message }) => `${basename(file)}:${line} ${message}`);
for (const name of targets) {
  if (shown.some(({ file }) => basename(file) === name)) continue;
  messages.push(`${name}: ${REQUIREMENTS_DIR} に無い`);
}

if (messages.length > 0) {
  process.stderr.write(`\n問題 ${messages.length} 件:\n`);
  for (const message of messages) process.stderr.write(`  ${message}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('\n問題なし\n');
}
