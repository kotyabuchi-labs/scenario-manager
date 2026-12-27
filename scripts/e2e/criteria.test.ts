import { afterEach, describe, expect, it } from 'vitest';

import {
  CRITERIA_ID,
  readRequirements,
  readRequirementsFrom,
} from './criteria';
import { stagedRequirementsSource } from './criteriaStaged';

import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const REQUIREMENTS_DIR = '.claude/requirements';
const VOTE_FILE = 'requirements-feedback-vote.md';
const TEMP_PREFIX = 'e2e-criteria-';
const FENCE = '```';
const temp = realpathSync.native(tmpdir());
const roots: string[] = [];

const headings = [
  '目的',
  '利用者と権限',
  '範囲',
  '利用者の流れ',
  '機能要件',
  '業務ルールと不変条件',
  '入力の検証とエラー時の振る舞い',
  '非機能要件',
  '決定事項',
  '未決定事項',
];

const criterion = [
  '- id: feedback.vote.add',
  '  kind: behavior',
  '  status: active',
  '  statement: 票数が1増えて表示される',
].join('\n');

const decision = [
  '- id: feedback.decision.vote-button',
  '  status: accepted',
  '  decision: 投票ボタンを表示する',
  '  reason: 一覧から操作できるため',
].join('\n');

const block = (name: string, body: string) =>
  [`${FENCE}${name}`, body, FENCE].join('\n');

const document = (
  sections: { [section: number]: string } = { 5: block('criteria', criterion) },
) =>
  [
    '# 投票 要件定義書',
    '- 状態: 確定',
    '- 画面モック: なし',
    '- 関連する計画: なし',
    ...headings.map((title, index) =>
      [`## ${index + 1}. ${title}`, sections[index + 1] ?? 'なし'].join('\n'),
    ),
    '',
  ].join('\n');

const fixture = () => {
  const root = mkdtempSync(join(temp, TEMP_PREFIX));
  roots.push(root);
  const directory = join(root, REQUIREMENTS_DIR);
  mkdirSync(directory, { recursive: true });
  return {
    root,
    write: (contents: string, name = VOTE_FILE) =>
      writeFileSync(join(directory, name), contents, 'utf8'),
  };
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    const child = relative(temp, realpathSync.native(root));
    if (!child.startsWith(TEMP_PREFIX) || child.includes(sep))
      throw new Error('fixture cleanup のパスが不正です');
    rmSync(root, { recursive: true, force: true });
  }
});

describe('readRequirements', () => {
  it('要件定義書の criteria と decisions をファイル名・行番号付きで読む', () => {
    const { root, write } = fixture();
    const file = `${REQUIREMENTS_DIR}/${VOTE_FILE}`;
    write(
      document({
        5: block('criteria', criterion),
        9: block('decisions', decision),
      }),
    );

    const { entries, problems } = readRequirements(root);
    expect(problems).toEqual([]);
    expect(entries).toEqual([
      {
        file,
        line: 15,
        id: 'feedback.vote.add',
        kind: 'behavior',
        status: 'active',
        statement: '票数が1増えて表示される',
      },
      {
        file,
        line: 28,
        id: 'feedback.decision.vote-button',
        kind: 'decision',
        status: 'accepted',
        statement: '投票ボタンを表示する',
      },
    ]);
  });

  it('実際の投票要件定義書を読み取れる', () => {
    const { root, write } = fixture();
    const contents = readFileSync(
      new URL(`../../${REQUIREMENTS_DIR}/${VOTE_FILE}`, import.meta.url),
      'utf8',
    );
    write(contents);
    const { entries, problems } = readRequirements(root);

    // 件数は要件定義書を直すたびに変わるので、文書の `- id:` の行から期待値を作る。
    const ids = [...contents.matchAll(/^- id: (\S+)$/gm)].map(([, id]) => id);
    expect(problems).toEqual([]);
    expect(ids.length).toBeGreaterThan(0);
    expect(entries.map(({ id }) => id).sort()).toEqual(ids.sort());
  });

  it('ブロックの無い旧形式を読み飛ばす', () => {
    const { root, write } = fixture();
    write('# 旧形式の要件定義書\n');
    const { files, entries, problems } = readRequirements(root);

    expect(files).toMatchObject([
      { file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`, legacy: true },
    ]);
    expect(entries).toEqual([]);
    expect(problems).toEqual([]);
  });

  it.each([
    'on',
    'no',
    '123',
    'true',
  ])('YAML の %s を文字列として読む', (value) => {
    const { root, write } = fixture();
    const body = criterion.replace(/statement:.+/, `statement: ${value}`);
    write(document({ 5: block('criteria', body) }));
    const { entries, problems } = readRequirements(root);

    expect(problems).toEqual([]);
    expect(entries).toMatchObject([{ statement: value }]);
  });

  it('引用符で囲んだ # と不適切を含む文を受け付ける', () => {
    const { root, write } = fixture();
    write(
      document({
        5: block(
          'criteria',
          criterion.replace(
            /statement:.+/,
            'statement: "不適切な操作には #1 を表示する"',
          ),
        ),
        9: block(
          'decisions',
          `${decision}\n  rejected:\n    - 代替案: 理由\n    - 省略記法`,
        ),
      }),
    );

    expect(readRequirements(root).problems).toEqual([]);
  });

  it.each([
    [
      '囲みの綴り違い',
      'critera',
      `囲み「${FENCE}critera」は criteria / decisions と読めない`,
    ],
    ['囲みの名前のあとの空白', 'criteria ', '名前のあとの空白を確かめる'],
    [
      'decisions の囲みの綴り違い',
      'decison',
      `囲み「${FENCE}decison」は criteria / decisions と読めない`,
    ],
  ])('%s を報告する', (_case, name, message) => {
    const { root, write } = fixture();
    write(document({ 5: block(name, criterion) }));
    const { files, problems } = readRequirements(root);

    expect(files).toMatchObject([{ legacy: false }]);
    expect(problems).toEqual([
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line: 14,
        message: expect.stringContaining(message),
      },
    ]);
  });

  it.each([
    ['ファイルの終わりまで閉じが無い decisions', 9, 'decisions', decision, 22],
    [
      '次の囲みまで閉じが無い criteria',
      5,
      'criteria',
      `${criterion}\n\n${block('text', '例')}`,
      14,
    ],
  ])('%s を報告する', (_case, section, name, body, line) => {
    const { root, write } = fixture();
    write(document({ [section]: `${FENCE}${name}\n${body}` }));
    const { files, entries, problems } = readRequirements(root);

    expect(files).toMatchObject([{ legacy: false }]);
    expect(entries).toEqual([]);
    expect(problems).toEqual([
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line,
        message: `${name} ブロックの閉じの ${FENCE} が無い`,
      },
    ]);
  });

  it('閉じの無いブロックだけを報告し、続くブロックは読む', () => {
    const { root, write } = fixture();
    write(
      document({
        5: `${FENCE}criteria\n${criterion}`,
        9: block('decisions', decision),
      }),
    );
    const { entries, problems } = readRequirements(root);

    expect(problems).toEqual([
      expect.objectContaining({
        line: 14,
        message: `criteria ブロックの閉じの ${FENCE} が無い`,
      }),
    ]);
    expect(entries.map(({ id }) => id)).toEqual([
      'feedback.decision.vote-button',
    ]);
  });

  it('改行が CRLF のブロックを読む', () => {
    const { root, write } = fixture();
    write(document().replaceAll('\n', '\r\n'));

    expect(readRequirements(root)).toMatchObject({
      problems: [],
      entries: [{ id: 'feedback.vote.add' }],
    });
  });

  it('criteria と decisions の件数をファイルごとに数える', () => {
    const { root, write } = fixture();
    const second = criterion.replace('vote.add', 'vote.remove');
    write(
      document({
        5: block('criteria', `${criterion}\n${second}`),
        9: block('decisions', decision),
      }),
    );

    expect(readRequirements(root).files).toMatchObject([
      { criteriaCount: 2, decisionCount: 1 },
    ]);
  });

  it.each([
    ['知らない入口の種類', 'scope: [api]'],
    ['同じ種類の重複', 'scope: [screen, screen]'],
    ['空の配列', 'scope: []'],
    ['配列でない値', 'scope: screen'],
  ])('scope の%sを報告する', (_case, scope) => {
    const { root, write } = fixture();
    write(document({ 5: block('criteria', `${criterion}\n  ${scope}`) }));
    expect(readRequirements(root).problems).toEqual([
      expect.objectContaining({
        message: expect.stringContaining('scope は screen | '),
      }),
    ]);
  });

  it('scope の入口の種類を読む', () => {
    const { root, write } = fixture();
    write(
      document({
        5: block('criteria', `${criterion}\n  scope: [screen, http-api]`),
      }),
    );
    expect(readRequirements(root)).toMatchObject({
      problems: [],
      entries: [{ scope: ['screen', 'http-api'] }],
    });
  });

  it('HTML コメントの中のブロックを報告する', () => {
    const { root, write } = fixture();
    write(document({ 5: `<!--\n${block('criteria', criterion)}\n-->` }));

    expect(readRequirements(root).problems).toEqual([
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line: 15,
        message: 'criteria ブロックが HTML コメントの中にある',
      },
    ]);
  });

  it.each([
    ['見出しの欠落', '## 3. 範囲', '範囲', '見出し「## 3. 範囲」が無い'],
    ['見出しの題名', '## 3. 範囲', '## 3. 対象', '題名は「範囲」にする'],
    [
      '見出しの順序',
      '## 3. 範囲\nなし\n## 4. 利用者の流れ',
      '## 4. 利用者の流れ\nなし\n## 3. 範囲',
      '番号順に並んでいない',
    ],
    ['状態の欠落', '- 状態: 確定', '', '冒頭の「- 状態:」が無い'],
    [
      '状態の値',
      '- 状態: 確定',
      '- 状態: 実装済み',
      '検討中 | 確定 のどれかにする',
    ],
    [
      '画面モックの欠落',
      '- 画面モック: なし',
      '',
      '冒頭の「- 画面モック:」が無い',
    ],
    [
      '関連する計画の欠落',
      '- 関連する計画: なし',
      '',
      '冒頭の「- 関連する計画:」が無い',
    ],
  ])('%s を報告する', (_case, before, after, message) => {
    const { root, write } = fixture();
    write(document().replace(before, after));
    const { problems } = readRequirements(root);

    expect(problems).toEqual([
      expect.objectContaining({ message: expect.stringContaining(message) }),
    ]);
  });

  it.each([
    ['YAML 構文エラー', 5, 'criteria', '- id: [', 'YAML として読めない'],
    [
      'YAML のキー重複',
      5,
      'criteria',
      `${criterion}\n  status: retired`,
      'YAML として読めない',
    ],
    [
      'YAML コメント',
      5,
      'criteria',
      `${criterion} # 注釈`,
      'ブロックにコメント（#）がある',
    ],
    [
      '配列でないブロック',
      5,
      'criteria',
      'id: feedback.vote.add',
      '「- id: ...」の並びになっていない',
    ],
    ['マッピングでない項目', 5, 'criteria', '- on', '項目でない行がある'],
    [
      'criteria を置けない節',
      4,
      'criteria',
      criterion,
      '「## 4.」には criteria ブロックを置かない',
    ],
    [
      'decisions を置けない節',
      5,
      'decisions',
      decision,
      'decisions ブロックは「## 9. 決定事項」に置く',
    ],
  ])('%s を報告する', (_case, section, name, body, message) => {
    const { root, write } = fixture();
    write(document({ [section]: block(name, body) }));

    expect(readRequirements(root).problems).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining(message) }),
    );
  });

  it('番号付きの節より前の criteria ブロックを、節の番号なしで報告する', () => {
    const { root, write } = fixture();
    write(
      document({}).replace(
        '- 関連する計画: なし',
        `- 関連する計画: なし\n\n${block('criteria', criterion)}`,
      ),
    );
    const messages = readRequirements(root).problems.map(
      ({ message }) => message,
    );

    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          '番号付きの節の外には criteria ブロックを置かない',
        ),
        expect.stringContaining('kind: behavior は番号付きの節の外に置かない'),
      ]),
    );
    expect(messages.join('\n')).not.toContain('undefined');
  });

  it.each([
    ['未知の項目', `${criterion}\n  extra: on`, '知らない項目「extra」'],
    [
      'ID の形式',
      criterion.replace('feedback.vote.add', 'feedback.vote.Add'),
      'id の形式が',
    ],
    [
      'ID の decision 段',
      criterion.replace('feedback.vote.add', 'feedback.vote.decision.add'),
      'decision の段は使わない',
    ],
    [
      'ID とファイル名',
      criterion.replace('feedback.vote.add', 'feedback.comment.add'),
      'id の先頭がファイル名',
    ],
    ['kind の値', criterion.replace('behavior', 'on'), 'のどれでもない: on'],
    [
      '節と kind の対応',
      criterion.replace('behavior', 'invariant'),
      'kind: invariant は「## 5.」に置かない',
    ],
    ['status の値', criterion.replace('active', 'no'), 'のどれでもない: no'],
    [
      'statement の欠落',
      criterion.replace(/\n {2}statement:.+/, ''),
      'statement が無い',
    ],
    [
      'statement の空文字',
      criterion.replace(/statement:.+/, 'statement: " "'),
      'statement が無い',
    ],
    [
      '曖昧な言葉',
      criterion.replace(/statement:.+/, 'statement: 適切に表示する'),
      '確かめ方の決まらない言葉がある: 適切',
    ],
  ])('criteria の %s を報告する', (_case, body, message) => {
    const { root, write } = fixture();
    write(document({ 5: block('criteria', body) }));

    expect(readRequirements(root).problems).toEqual([
      expect.objectContaining({
        line: 15,
        message: expect.stringContaining(message),
      }),
    ]);
  });

  it.each([
    ['未知の項目', `${decision}\n  statement: on`, '知らない項目「statement」'],
    [
      'ID の形式',
      decision.replace('feedback.decision', 'feedback.decisions'),
      'id の形式が',
    ],
    [
      'ID とファイル名',
      decision.replace('feedback.decision', 'scenarios.decision'),
      'id の先頭がファイル名',
    ],
    [
      'ID の話題',
      decision.replace('vote-button', 'comment-button'),
      '話題のファイルの decisions は',
    ],
    [
      'status の値',
      decision.replace('accepted', 'active'),
      'のどれでもない: active',
    ],
    [
      'decision の欠落',
      decision.replace(/\n {2}decision:.+/, ''),
      'decision が無い',
    ],
    ['reason の欠落', decision.replace(/\n {2}reason:.+/, ''), 'reason が無い'],
    [
      'supersededBy の欠落',
      decision.replace('accepted', 'superseded'),
      'superseded なのに supersededBy が無い',
    ],
    [
      '不要な supersededBy',
      `${decision}\n  supersededBy: [on]`,
      'superseded でないのに supersededBy がある',
    ],
    ['配列でない rejected', `${decision}\n  rejected: no`, 'rejected は'],
    [
      '複数キーの rejected 要素',
      `${decision}\n  rejected: [{案: 理由, 別案: 理由}]`,
      'rejected は',
    ],
  ])('decisions の %s を報告する', (_case, body, message) => {
    const { root, write } = fixture();
    write(document({ 9: block('decisions', body) }));

    expect(readRequirements(root).problems).toEqual([
      expect.objectContaining({
        line: 23,
        message: expect.stringContaining(message),
      }),
    ]);
  });

  it('別ファイルの accepted な設計判断を参照できる', () => {
    const { root, write } = fixture();
    write(
      document({ 9: block('decisions', decision) }),
      'requirements-feedback.md',
    );
    const superseded = decision
      .replace('vote-button', 'vote-old')
      .replace('accepted', 'superseded');
    const body = `${superseded}\n  supersededBy: feedback.decision.vote-button`;
    write(document({ 9: block('decisions', body) }));

    expect(readRequirements(root).problems).toEqual([]);
  });

  it.each([
    [
      '自分自身',
      'feedback.decision.vote-button',
      '',
      'supersededBy が自分自身を指している',
    ],
    [
      '存在しない ID',
      'feedback.decision.vote-unknown',
      '',
      'が decisions に無い',
    ],
    ['criteria の ID', 'feedback.vote.add', '', 'が decisions に無い'],
    [
      'accepted でない ID',
      'feedback.decision.vote-old',
      decision
        .replace('vote-button', 'vote-old')
        .replace('accepted', 'superseded')
        .concat('\n  supersededBy: feedback.decision.vote-button'),
      'が accepted でない',
    ],
  ])('supersededBy が %s を指すと報告する', (_case, id, target, message) => {
    const { root, write } = fixture();
    const superseded = `${decision.replace('accepted', 'superseded')}\n  supersededBy: ${id}`;
    write(
      document({
        5: block('criteria', criterion),
        9: block('decisions', [superseded, target].filter(Boolean).join('\n')),
      }),
    );

    expect(readRequirements(root).problems).toContainEqual({
      file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
      line: 28,
      message: expect.stringContaining(message),
    });
  });

  it('同じファイルの重複を両方の行で報告する', () => {
    const { root, write } = fixture();
    write(document({ 5: block('criteria', `${criterion}\n${criterion}`) }));

    expect(readRequirements(root).problems).toEqual([
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line: 15,
        message: `feedback.vote.add: id が重複している（${VOTE_FILE}:19 にもある）`,
      },
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line: 19,
        message: `feedback.vote.add: id が重複している（${VOTE_FILE}:15 にもある）`,
      },
    ]);
  });

  it('ファイルをまたぐ重複を両方のファイルで報告する', () => {
    const { root, write } = fixture();
    const featureFile = 'requirements-feedback.md';
    write(document(), featureFile);
    write(document());

    expect(readRequirements(root).problems).toEqual([
      {
        file: `${REQUIREMENTS_DIR}/${VOTE_FILE}`,
        line: 15,
        message: `feedback.vote.add: id が重複している（${featureFile}:15 にもある）`,
      },
      {
        file: `${REQUIREMENTS_DIR}/${featureFile}`,
        line: 15,
        message: `feedback.vote.add: id が重複している（${VOTE_FILE}:15 にもある）`,
      },
    ]);
  });
});

describe('CRITERIA_ID', () => {
  it('ハイフンを含む3段または4段の ID に一致する', () => {
    expect(CRITERIA_ID.test('feedback.vote.add-persists')).toBe(true);
    expect(CRITERIA_ID.test('feedback.vote.toggle.add')).toBe(true);
    expect(CRITERIA_ID.test('feedback.vote')).toBe(false);
    expect(CRITERIA_ID.test('feedback.vote.toggle.add.extra')).toBe(false);
    expect(CRITERIA_ID.test('feedback.vote.add--persists')).toBe(false);
  });
});

describe('stagedRequirementsSource', () => {
  const repository = () => {
    const { root, write } = fixture();
    writeFileSync(join(root, 'empty-git-config'), '');
    const env = { ...process.env };
    for (const key of Object.keys(env))
      if (/^GIT_/i.test(key)) Reflect.deleteProperty(env, key);
    env.GIT_CONFIG_GLOBAL = join(root, 'empty-git-config');
    env.GIT_CONFIG_NOSYSTEM = '1';
    const git = (args: string[]) =>
      execFileSync('git', ['-C', root, ...args], {
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    git(['init', '--quiet', '--template=']);
    return { root, write, git };
  };

  it('作業ツリーではなく index の内容を検査する', () => {
    const { root, write, git } = repository();
    write(document({ 5: block('criteria', criterion) }));
    git(['add', '--', REQUIREMENTS_DIR]);
    // ステージした後に作業ツリーだけを壊す
    write(
      document({
        5: block('criteria', criterion.replace('behavior', 'unknown')),
      }),
    );

    expect(readRequirements(root).problems).not.toEqual([]);
    const staged = readRequirementsFrom(stagedRequirementsSource(root));
    expect(staged.problems).toEqual([]);
    expect(staged.entries.map(({ id }) => id)).toEqual(['feedback.vote.add']);
  });

  it('index の違反を見つける', () => {
    const { root, write, git } = repository();
    write(
      document({
        5: block('criteria', criterion.replace('behavior', 'unknown')),
      }),
    );
    git(['add', '--', REQUIREMENTS_DIR]);
    write(document({ 5: block('criteria', criterion) }));

    expect(readRequirements(root).problems).toEqual([]);
    expect(
      readRequirementsFrom(stagedRequirementsSource(root)).problems,
    ).not.toEqual([]);
  });

  it('まだステージしていない要件定義書は読まない', () => {
    const { root, write } = repository();
    write(
      document({
        5: block('criteria', criterion.replace('behavior', 'unknown')),
      }),
    );

    const staged = readRequirementsFrom(stagedRequirementsSource(root));
    expect(staged).toMatchObject({ files: [], entries: [], problems: [] });
  });
});

describe('通常の criteria の検証条件', () => {
  const pair =
    '  conditions:\n    - id: add\n      expectation: 追加できる\n    - id: remove\n      expectation: 取り消せる';
  it('2条件を持つ正しい文書を読み、親 ID は変えない', () => {
    const { root, write } = fixture();
    write(document({ 5: block('criteria', `${criterion}\n${pair}`) }));
    const result = readRequirements(root);
    expect(result.problems).toEqual([]);
    expect(result.entries[0]).toMatchObject({
      conditions: [{ id: 'add' }, { id: 'remove' }],
    });
  });
  it.each([
    pair.replace('id: remove', 'id: add'),
    pair.replace('id: add', 'id: A'),
    pair.replace('取り消せる', '追加できる'),
    pair.replace('追加できる', '""'),
    `${pair}\n  scope: [screen]`,
    '  conditions: []',
  ])('不正な条件を拒否する %s', (yaml) => {
    const { root, write } = fixture();
    write(document({ 5: block('criteria', `${criterion}\n${yaml}`) }));
    expect(
      readRequirements(root).problems.some((p) =>
        p.message.includes('conditions'),
      ),
    ).toBe(true);
  });
});
