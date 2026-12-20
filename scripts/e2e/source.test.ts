import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  registerGitFixtureTemplates,
  removeFixtureRoot,
} from './fixtures/gitFixtureTemplates';
import fixture from './fixtures/source/project.json';
import routeFixture from './fixtures/source/routes.json';
import { buildInventory } from './inventory';
import { loadProductAndStorySources, loadSource } from './source';

import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const roots: string[] = [];
const git = (root: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    stdio: 'pipe',
  });
const write = (root: string, file: string, content: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
};

// 改行の種類ごとに、ページだけを index に載せた雛形を作る。
const copyTemplate = registerGitFixtureTemplates(
  'inventory-source-',
  [false, true],
  (root, crlf: boolean) => {
    for (const [file, content] of Object.entries(fixture)) {
      write(root, file, crlf ? content.replaceAll('\n', '\r\n') : content);
    }
    git(root, 'init', '--quiet');
    git(root, 'add', '--', 'src/app/page.tsx');
    return { root };
  },
);

const createProject = (crlf = false) => {
  const { root } = copyTemplate(crlf);
  roots.push(root);
  return root;
};

afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) removeFixtureRoot(root);
});

describe('loadSource', () => {
  it('外部checkoutを指すGit環境変数を無視し、親環境はそのまま保つ', () => {
    const root = createProject();
    const foreign = createProject();
    const ignored = 'src/foreign.ts';
    const local = 'src/local.ts';
    write(root, '.gitignore', `${ignored}\n`);
    write(root, ignored, 'export const ignored = 1;\n');
    write(root, local, 'export const local = 1;\n');
    write(foreign, ignored, 'export const foreign = 1;\n');
    git(foreign, 'add', '--', ignored);
    const expected = buildInventory(loadSource(root));
    const pollution = {
      GIT_DIR: path.join(foreign, '.git'),
      GIT_WORK_TREE: foreign,
      GIT_INDEX_FILE: path.join(foreign, '.git', 'index'),
    };
    for (const [name, value] of Object.entries(pollution))
      vi.stubEnv(name, value);
    const source = loadSource(root);
    expect(source.files.map(({ path }) => path)).toContain(local);
    expect(source.files.map(({ path }) => path)).not.toContain(ignored);
    expect(buildInventory(source)).toEqual(expected);
    for (const [name, value] of Object.entries(pollution))
      expect(process.env[name]).toBe(value);
  });

  it('build前後とrun変更後もignoredの補助型を入口へ追加しない', () => {
    const root = createProject();
    write(root, '.gitignore', 'src/ignored.ts\nnext-env.d.ts\n.next-e2e/\n');
    write(
      root,
      'tsconfig.json',
      JSON.stringify({
        extends: './tsconfig.base.json',
        include: ['src/**/*', 'next-env.d.ts', '.next-e2e/**/*.ts'],
      }),
    );
    const before = buildInventory(loadSource(root));
    for (const run of ['first', 'second']) {
      write(
        root,
        'next-env.d.ts',
        `import './.next-e2e/${run}/types/routes.d.ts';\n`,
      );
      write(
        root,
        `.next-e2e/${run}/types/routes.d.ts`,
        `declare const generatedRoute: '${run}';\n`,
      );
      const source = loadSource(root);
      expect(
        source.program
          .getSourceFiles()
          .some(
            (file) =>
              file.fileName.includes('next-env.d.ts') ||
              file.fileName.includes('.next-e2e/'),
          ),
      ).toBe(false);
      expect(buildInventory(source)).toEqual(before);
    }
  });

  it('ignore対象でもGitに追加した補助型は読込み変更を検出する', () => {
    const root = createProject();
    write(root, '.gitignore', 'src/ignored.ts\nnext-env.d.ts\n');
    write(
      root,
      'tsconfig.json',
      JSON.stringify({
        extends: './tsconfig.base.json',
        include: ['src/**/*', 'next-env.d.ts'],
      }),
    );
    write(root, 'next-env.d.ts', 'declare const buildValue: string;\n');
    git(root, 'add', '--force', '--', 'next-env.d.ts');
    const before = loadSource(root);
    expect(before.manifest.files.map((file) => file.path)).toContain(
      'next-env.d.ts',
    );
    write(root, 'next-env.d.ts', 'declare const buildValue: number;\n');
    expect(loadSource(root).manifest.fingerprint).not.toBe(
      before.manifest.fingerprint,
    );
  });

  it.each([
    'import',
    'reference',
  ])('実装が明示参照するignored型はsnapshotに残す: %s', (mode) => {
    const root = createProject();
    write(root, '.gitignore', 'src/ignored.ts\n.next-e2e/\n');
    write(
      root,
      '.next-e2e/types/result.d.ts',
      'export type Result = string;\n',
    );
    write(
      root,
      'src/generatedConsumer.ts',
      mode === 'import'
        ? "import type { Result } from '../.next-e2e/types/result'; export const value: Result = 'value';\n"
        : '/// <reference path="../.next-e2e/types/result.d.ts" />\nexport const value = 1;\n',
    );
    const before = loadSource(root);
    expect(before.manifest.files.map((file) => file.path)).toContain(
      '.next-e2e/types/result.d.ts',
    );
    write(
      root,
      '.next-e2e/types/result.d.ts',
      'export type Result = number;\n',
    );
    expect(loadSource(root).manifest.fingerprint).not.toBe(
      before.manifest.fingerprint,
    );
  });

  it('Storybook入口のProgramを分け、storyから到達した通常sourceだけを索引化する', () => {
    const root = createProject();
    const component = 'src/StoryComponent.tsx';
    const story = 'src/StoryComponent.stories.tsx';
    write(root, component, 'export const Component = () => null;');
    const product = loadSource(root);
    write(
      root,
      story,
      "import {Component} from './StoryComponent'; export default {}; export const Example = {render: () => <Component/>};",
    );
    const storybook = loadSource(root, undefined, { entryMode: 'storybook' });
    expect(storybook.program).not.toBe(product.program);
    expect(
      storybook.program
        .getRootFileNames()
        .some((file) => file.replaceAll('\\', '/').endsWith(story)),
    ).toBe(true);
    expect(storybook.files.map(({ path }) => path)).toEqual([
      story,
      component,
      'src/lib/value.stories.tsx',
    ]);
    expect(loadSource(root).manifest).toEqual(product.manifest);
  });

  it('productとstoryを1つのProgramで読んでも、productのcontextにはstoryのファイルを見せない', () => {
    const root = createProject();
    const story = 'src/StoryOnly.stories.tsx';
    write(root, story, 'export default {}; export const Example = {};');
    const [product, storybook] = loadProductAndStorySources(root);
    const paths = (files: readonly ts.SourceFile[]) =>
      files.map(({ fileName }) =>
        path.relative(root, fileName).replaceAll('\\', '/'),
      );
    expect(paths(storybook.projectFiles)).toContain(story);
    expect(paths(product.projectFiles)).not.toContain(story);
  });

  it('入口からたどった範囲がProgramの読み込みより狭いときは、黙って進まずに止める', () => {
    const root = createProject();
    // JSDoc の import 型は ts.preProcessFile では拾えないが、JS の Program は読み込む。
    write(root, 'src/lib/onlyFromJsdoc.test.ts', 'export type Value = string;');
    write(
      root,
      'src/lib/jsdocEntry.js',
      "/** @param {import('./onlyFromJsdoc.test').Value} value */\nexport const pass = (value) => value;",
    );
    expect(() => loadProductAndStorySources(root)).toThrow(
      'src/lib/onlyFromJsdoc.test.ts',
    );
  });

  it('trackedとuntrackedを列挙しtests・stories・生成物・ignoreを入口から除く', () => {
    const source = loadSource(createProject());
    expect(source.files.map((file) => file.path)).toEqual([
      'src/app/page.tsx',
      'src/components/Widget.jsx',
      'src/generated/code.ts',
      'src/lib/CamelCase.ts',
      'src/lib/space name.js',
      'src/lib/value.ts',
      'src/stories/helper.ts',
      'src/tests/helper.ts',
    ]);
    expect(source.diagnostics).toEqual([]);
    expect(source.manifest.files.map((file) => file.path)).toContain(
      'src/db/types.ts',
    );
    expect(source.manifest.files.map((file) => file.path)).toContain(
      'src/global.d.ts',
    );
  });

  it('一般名のapp segmentとActionを保持し、全ファイルの変更をfingerprintへ反映する', () => {
    const root = createProject();
    for (const [file, content] of Object.entries(routeFixture))
      write(root, file, content);
    const before = loadSource(root);
    const inventory = buildInventory(before);
    for (const file of Object.keys(routeFixture)) {
      expect(before.files.map((entry) => entry.path)).toContain(file);
      if (!file.endsWith('/actions.ts')) {
        expect(inventory.nodes.map((node) => node.source.file)).toContain(file);
      }
    }
    // noLibのsource探索fixtureではError/Responseの実体は解決できない。
    // 新しい依存抽出も通常segmentの呼出を捨てず、3箇所を診断する。
    expect(before.diagnostics).toEqual([]);
    expect(
      inventory.diagnostics.map(({ code, source }) => ({
        code,
        file: source?.file,
      })),
    ).toEqual([
      { code: 'UNRESOLVED_CALL', file: 'src/app/api/tests/route.ts' },
      { code: 'UNRESOLVED_CALL', file: 'src/stories/helper.ts' },
      { code: 'UNRESOLVED_CALL', file: 'src/tests/helper.ts' },
    ]);
    for (const [file, content] of Object.entries(routeFixture))
      write(root, file, `${content}// 更新\n`);
    const after = loadSource(root);
    expect(after.manifest.fingerprint).not.toBe(before.manifest.fingerprint);
    for (const file of Object.keys(routeFixture)) {
      expect(
        after.manifest.files.find((entry) => entry.path === file)?.hash,
      ).not.toBe(
        before.manifest.files.find((entry) => entry.path === file)?.hash,
      );
    }
  });

  it.each([
    'relative',
    'symlink',
  ])('通常の外部継承configを拒否する: %s', (mode) => {
    const root = createProject();
    const outside = createProject();
    let extendsPath = path
      .relative(root, path.join(outside, 'tsconfig.base.json'))
      .replaceAll('\\', '/');
    if (mode === 'symlink') {
      symlinkSync(
        outside,
        path.join(root, 'linked'),
        process.platform === 'win32' ? 'junction' : 'dir',
      );
      extendsPath = './linked/tsconfig.base.json';
    }
    write(
      root,
      'tsconfig.json',
      JSON.stringify({
        extends: extendsPath,
        compilerOptions: { noLib: true, types: [] },
        include: ['src/**/*'],
      }),
    );
    const source = loadSource(root);
    expect(source.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'SOURCE_OUTSIDE_ROOT',
    );
    expect(source.manifest.files.map((file) => file.path)).not.toContain(
      extendsPath,
    );
    expect(
      source.manifest.files.every(
        (file) =>
          !file.path.startsWith('../') && !file.path.startsWith('linked/'),
      ),
    ).toBe(true);
  });

  it('正規node_modules packageからの継承configは外部storeでも読める', () => {
    const root = createProject();
    const outside = createProject();
    write(
      outside,
      'package/tsconfig.json',
      '{ "compilerOptions": { "noLib": true, "types": [] } }',
    );
    mkdirSync(path.join(root, 'node_modules/@fixture'), { recursive: true });
    symlinkSync(
      path.join(outside, 'package'),
      path.join(root, 'node_modules/@fixture/config'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    write(
      root,
      'tsconfig.json',
      JSON.stringify({
        extends: '@fixture/config/tsconfig.json',
        include: ['src/**/*'],
      }),
    );
    const source = loadSource(root);
    expect(source.diagnostics).toEqual([]);
    expect(source.manifest.files.map((file) => file.path)).toContain(
      'node_modules/@fixture/config/tsconfig.json',
    );
    expect(
      source.manifest.files.every((file) => !file.path.startsWith('../')),
    ).toBe(true);
  });

  it('通常sourceのsymlinkはpath中のnode_modulesという文字列で許可されない', () => {
    const root = createProject();
    const outside = createProject();
    write(outside, 'exposed/remote.ts', 'export const remote = 1;');
    mkdirSync(path.join(root, 'src/nested'), { recursive: true });
    symlinkSync(
      path.join(outside, 'exposed'),
      path.join(root, 'src/nested/node_modules'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    write(
      root,
      'src/importer.ts',
      "import { remote } from './nested/node_modules/remote'; export { remote };",
    );
    const source = loadSource(root);
    expect(source.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'SOURCE_OUTSIDE_ROOT',
    );
    expect(
      source.program
        .getSourceFiles()
        .some((file) => file.text.includes('export const remote = 1')),
    ).toBe(false);
  });

  it('入れ子のcheckoutでも、祖先directoryのnode_modulesは読まずエラーにもしない', () => {
    // 親リポジトリの中に作ったgit worktreeを模す。package解決が祖先へ遡っても、
    // 祖先にnode_modulesが無い環境（CI等）と同じく未解決として扱う。
    const outer = createProject();
    write(
      outer,
      'node_modules/ancestor-only/package.json',
      JSON.stringify({ name: 'ancestor-only', types: 'index.d.ts' }),
    );
    write(
      outer,
      'node_modules/ancestor-only/index.d.ts',
      'export declare const ancestor: number;',
    );
    const root = path.join(outer, 'nested');
    for (const [file, content] of Object.entries(fixture))
      write(root, file, content);
    write(
      root,
      'src/importer.ts',
      "import { ancestor } from 'ancestor-only'; export { ancestor };",
    );
    git(root, 'init', '--quiet');
    git(root, 'add', '--', 'src/app/page.tsx', 'src/importer.ts');
    const source = loadSource(root);
    expect(source.files.map((file) => file.path)).toContain('src/importer.ts');
    expect(
      source.diagnostics.map((diagnostic) => diagnostic.code),
    ).not.toContain('SOURCE_OUTSIDE_ROOT');
    expect(
      source.program
        .getSourceFiles()
        .some((file) => file.text.includes('ancestor: number')),
    ).toBe(false);
  });

  it('extendsとpathsを使ってalias先の型を解決する', () => {
    const source = loadSource(createProject());
    const page = source.files.find(
      (file) => file.path === 'src/app/page.tsx',
    )?.sourceFile;
    expect(page).toBeDefined();
    const declaration = page?.statements.find(ts.isImportDeclaration);
    const bindings = declaration?.importClause?.namedBindings;
    expect(bindings && ts.isNamedImports(bindings)).toBe(true);
    if (!bindings || !ts.isNamedImports(bindings))
      throw new Error('fixtureのimportがありません');
    const name = bindings.elements[0]?.name;
    if (!name) throw new Error('fixtureのsymbolがありません');
    const alias = source.checker.getSymbolAtLocation(name);
    if (!alias) throw new Error('aliasを解決できません');
    const target = source.checker.getAliasedSymbol(alias);
    expect(target.getName()).toBe('value');
    expect(
      source.checker.typeToString(source.checker.getTypeAtLocation(name)),
    ).toBe('string');
  });

  it('allowJs未指定でもGitのJS・JSX入口を抽出対象に保つ', () => {
    const root = createProject();
    const config = readFileSync(path.join(root, 'tsconfig.base.json'), 'utf8');
    write(root, 'tsconfig.base.json', config.replace('"allowJs":true,', ''));
    const source = loadSource(root);
    expect(source.files.map((file) => file.path)).toContain(
      'src/lib/space name.js',
    );
    expect(source.files.map((file) => file.path)).toContain(
      'src/components/Widget.jsx',
    );
  });

  it('配置・drive区切り・CRLFが異なっても同じsnapshotはbyte一致する', () => {
    const root = createProject();
    const first = loadSource(root);
    const second = loadSource(createProject(true).replaceAll('\\', '/'));
    expect(JSON.stringify(first.manifest)).toBe(
      JSON.stringify(second.manifest),
    );
    expect(loadSource(root).manifest).toEqual(first.manifest);
    expect(JSON.stringify(first.manifest)).not.toContain(root);
    expect(
      first.files.every((file) => !file.sourceFile.text.includes('\r')),
    ).toBe(true);
    expect(
      second.files.every((file) => !file.sourceFile.text.includes('\r')),
    ).toBe(true);
  });

  it('継承configと生成型の変更もfingerprintへ反映する', () => {
    const root = createProject();
    const original = loadSource(root).manifest.fingerprint;
    const config = readFileSync(path.join(root, 'tsconfig.base.json'), 'utf8');
    write(
      root,
      'tsconfig.base.json',
      config.replace('"noLib":true', '"noLib":true,"strict":true'),
    );
    const changedConfig = loadSource(root).manifest.fingerprint;
    expect(changedConfig).not.toBe(original);
    write(root, 'src/db/types.ts', 'export type Row = { title: number };');
    expect(loadSource(root).manifest.fingerprint).not.toBe(changedConfig);
  });

  it('ignoreパターンと一致してもtrackedなら入口として保持する', () => {
    const root = createProject();
    git(root, 'add', '--force', '--', 'src/ignored.ts');
    const source = loadSource(root);
    expect(source.files.map((file) => file.path)).toContain('src/ignored.ts');
    expect(source.diagnostics).toEqual([]);
  });

  it('構文エラーをsource位置付きで報告し、アプリを実行しない', () => {
    const root = createProject();
    write(
      root,
      'src/broken.ts',
      "throw new Error('never execute');\nexport const broken = ;\n",
    );
    expect(loadSource(root).diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'SOURCE_PARSE_ERROR',
        severity: 'error',
        source: expect.objectContaining({ file: 'src/broken.ts', line: 2 }),
      }),
    );
  });

  it('未stage削除を現在snapshotから除き、不正configは診断する', () => {
    const root = createProject();
    rmSync(path.join(root, 'src/app/page.tsx'));
    write(
      root,
      'tsconfig.json',
      '{ "compilerOptions": { "target": "invalid" } }',
    );
    const source = loadSource(root);
    expect(source.files.map((file) => file.path)).not.toContain(
      'src/app/page.tsx',
    );
    expect(source.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'SOURCE_CONFIG_ERROR',
    );
  });

  it('リポジトリ外へのdirectory symlinkを入口とimport解決の両方で拒否する', () => {
    const root = createProject();
    const outside = createProject();
    write(outside, 'exposed/remote.ts', 'export const remote = 1;');
    symlinkSync(
      path.join(outside, 'exposed'),
      path.join(root, 'src/external'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(
      loadSource(root).diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('SOURCE_OUTSIDE_ROOT');
    write(
      root,
      'src/importer.ts',
      "import { remote } from './external/remote'; export { remote };",
    );
    const source = loadSource(root);
    expect(
      source.files.some((file) => file.path.startsWith('src/external/')),
    ).toBe(false);
    expect(source.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'SOURCE_OUTSIDE_ROOT',
    );
    expect(
      source.program
        .getSourceFiles()
        .some((file) => file.text.includes('export const remote = 1')),
    ).toBe(false);
  });
});
