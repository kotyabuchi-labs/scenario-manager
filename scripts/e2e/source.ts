import ts from 'typescript';

import { gitRead } from './gitObjects';
import { gitTokens } from './gitRecords';
import { isSourceEntry, isStorySourceEntry } from './sourceFiles';
import {
  createSnapshotSystem,
  type createStablePackageSystem,
  isPackageInput,
  type SnapshotFiles,
} from './sourceSnapshotSystem';

import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

import type { InventoryDiagnostic, SourceManifest } from './inventorySchema';

const posix = (value: string) => value.replaceAll('\\', '/');
const normalizeText = (value: string) => value.replace(/\r\n?/g, '\n');
const compare = (left: string, right: string) =>
  left < right ? -1 : left > right ? 1 : 0;

/** 名前を受けずにimportした相対パスのCSSの、ルートからのパス。 */
export const sideEffectAssetPath = (statement: ts.Statement, file: string) => {
  if (
    !ts.isImportDeclaration(statement) ||
    statement.importClause !== undefined ||
    !ts.isStringLiteral(statement.moduleSpecifier)
  )
    return undefined;
  const specifier = statement.moduleSpecifier.text;
  if (!specifier.startsWith('.') || !specifier.endsWith('.css'))
    return undefined;
  const asset = path.posix.join(path.posix.dirname(file), specifier);
  return asset.startsWith('../') ? undefined : asset;
};
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const isInside = (root: string, file: string) => {
  const relative = path.relative(root, file);
  return (
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
};

/** Gitを母集団の正本にし、ignore対象の未追跡ファイルを入口へ混ぜない。 */
const listGitFiles = (root: string) =>
  [
    ...new Set(
      gitTokens(
        gitRead(root, [
          'ls-files',
          '-z',
          '--cached',
          '--others',
          '--exclude-standard',
          '--',
        ]),
      ),
    ),
  ].sort(compare);

/** マシン固有の絶対pathを出力へ含めず、Gitにある大小文字を保持する。 */
const createPaths = (root: string, gitFiles: string[]) => {
  const canonical = (file: string) =>
    ts.sys.useCaseSensitiveFileNames ? file : file.toLowerCase();
  const gitPaths = new Map(
    gitFiles.map((file) => [canonical(path.resolve(root, file)), file]),
  );
  return (file: string) =>
    gitPaths.get(canonical(path.resolve(file))) ??
    posix(path.relative(root, file));
};

const createDiagnostic = (
  diagnostic: ts.Diagnostic,
  code: string,
  root: string,
  relative: (file: string) => string,
): InventoryDiagnostic => {
  const position = diagnostic.file?.getLineAndCharacterOfPosition(
    diagnostic.start ?? 0,
  );
  return {
    code,
    severity: 'error',
    message: normalizeText(
      ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
    )
      .replaceAll(posix(root), '.')
      .replaceAll(root, '.'),
    ...(diagnostic.file && position
      ? {
          source: {
            file: relative(diagnostic.file.fileName),
            line: position.line + 1,
            column: position.character + 1,
          },
        }
      : {}),
  };
};

/** 外部へのsymlinkと直接の範囲外importを、Compilerの読込前に拒否する。 */
const createFileAccess = (
  root: string,
  relative: (file: string) => string,
  diagnostics: InventoryDiagnostic[],
) => {
  const physicalRoot = realpathSync(root);
  const nodeModules = path.join(root, 'node_modules');
  const packageRoots = new Set([
    realpathSync(path.dirname(ts.getDefaultLibFilePath({}))),
  ]);
  if (existsSync(nodeModules)) packageRoots.add(realpathSync(nodeModules));
  const packageAliases = new Map<string, string>();
  const isPackageFile = (absolute: string, physical: string) => {
    if (isInside(root, absolute)) {
      if (!isInside(nodeModules, absolute)) return false;
      // 正規のpackage入口から辿った実体だけを、以後の型解決にも許可する。
      const parts = path.relative(nodeModules, absolute).split(path.sep);
      const length = parts[0]?.startsWith('@') ? 2 : 1;
      const packagePath = path.join(nodeModules, ...parts.slice(0, length));
      if (existsSync(packagePath)) {
        const physicalPackage = realpathSync(packagePath);
        packageRoots.add(physicalPackage);
        packageAliases.set(physicalPackage, packagePath);
      }
      return true;
    }
    return [...packageRoots].some(
      (packageRoot) =>
        isInside(packageRoot, absolute) && isInside(packageRoot, physical),
    );
  };
  // package解決は見つかるまで祖先directoryのnode_modulesを遡る。親リポジトリの中に置いた
  // worktreeでだけ見つかる環境依存の実体なので、読まず、祖先に無い環境と同じく未解決にする。
  const isAncestorPackagePath = (absolute: string) => {
    const segments = path.relative(root, absolute).split(path.sep);
    const firstDown = segments.findIndex((segment) => segment !== '..');
    return firstDown > 0 && segments[firstDown] === 'node_modules';
  };
  const checked = new Map<string, boolean>();
  const isAllowed = (file: string) => {
    const absolute = path.resolve(file);
    const cached = checked.get(absolute);
    if (cached !== undefined) return cached;
    if (isAncestorPackagePath(absolute)) {
      checked.set(absolute, false);
      return false;
    }
    if (!existsSync(absolute)) return true;
    const physical = realpathSync(absolute);
    const allowed =
      isInside(physicalRoot, physical) || isPackageFile(absolute, physical);
    checked.set(absolute, allowed);
    if (!allowed)
      diagnostics.push({
        code: 'SOURCE_OUTSIDE_ROOT',
        severity: 'error',
        message: `リポジトリ外のsourceは読み込めません: ${relative(absolute)}`,
        source: { file: relative(absolute), line: 1, column: 1 },
      });
    return allowed;
  };
  const readFile = (file: string) => {
    if (!isAllowed(file)) return undefined;
    const content = ts.sys.readFile(file);
    return content === undefined ? undefined : normalizeText(content);
  };
  const manifestPath = (file: string) => {
    const alias = [...packageAliases]
      .sort(([left], [right]) => right.length - left.length)
      .find(([physical]) => isInside(physical, file));
    return alias
      ? relative(path.join(alias[1], path.relative(alias[0], file)))
      : relative(file);
  };
  return { isAllowed, readFile, manifestPath };
};

const readConfig = (
  root: string,
  relative: (file: string) => string,
  diagnostics: InventoryDiagnostic[],
  contents: Map<string, string>,
  access: ReturnType<typeof createFileAccess>,
  system: Pick<
    ts.System,
    | 'readFile'
    | 'fileExists'
    | 'readDirectory'
    | 'directoryExists'
    | 'getDirectories'
    | 'realpath'
  >,
) => {
  const config = ts.getParsedCommandLineOfConfigFile(
    path.join(root, 'tsconfig.json'),
    {},
    {
      ...ts.sys,
      ...system,
      getCurrentDirectory: () => root,
      readFile: (file) => {
        const raw = system.readFile(file);
        if (raw === undefined) return undefined;
        const text = normalizeText(raw);
        contents.set(access.manifestPath(file), text);
        return text;
      },
      onUnRecoverableConfigFileDiagnostic: (diagnostic) =>
        diagnostics.push(
          createDiagnostic(diagnostic, 'SOURCE_CONFIG_ERROR', root, relative),
        ),
    },
  );
  for (const diagnostic of config?.errors ?? [])
    diagnostics.push(
      createDiagnostic(diagnostic, 'SOURCE_CONFIG_ERROR', root, relative),
    );
  return config;
};

const createManifest = (contents: Map<string, string>): SourceManifest => {
  const files = [...contents]
    .sort(([left], [right]) => compare(left, right))
    .map(([file, content]) => ({ path: file, hash: hash(content) }));
  return { files, fingerprint: hash(JSON.stringify(files)) };
};

type EntryMode = 'product' | 'storybook';

/** 既定のlibと外部パッケージを除いた、プロジェクトのファイルかを判定する。 */
export const isProjectSourceFile =
  (program: ts.Program) => (sourceFile: ts.SourceFile) =>
    !program.isSourceFileDefaultLibrary(sourceFile) &&
    !program.isSourceFileFromExternalLibrary(sourceFile);
type Snapshot = SnapshotFiles & {
  packages: ReturnType<typeof createStablePackageSystem>['system'];
};

/**
 * 入口からimport・reference・型参照をたどり、そのcontextが見てよいプロジェクトのファイルを集める。
 * 解決はProgramと同じhost・optionsで行うので、Programの読み込み範囲と一致する。
 */
const collectReachable = (
  program: ts.Program,
  host: ts.CompilerHost,
  options: ts.CompilerOptions,
  cache: ts.ModuleResolutionCache,
  starts: readonly string[],
) => {
  const reached = new Set<ts.SourceFile>();
  const queue = [...starts];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    const sourceFile = program.getSourceFile(file);
    if (sourceFile === undefined || reached.has(sourceFile)) continue;
    reached.add(sourceFile);
    const { fileName, text } = sourceFile;
    const info = ts.preProcessFile(text, true, true);
    for (const { fileName: specifier } of info.importedFiles) {
      const resolved = ts.resolveModuleName(
        specifier,
        fileName,
        options,
        host,
        cache,
      ).resolvedModule;
      if (resolved !== undefined && !resolved.isExternalLibraryImport)
        queue.push(resolved.resolvedFileName);
    }
    for (const { fileName: reference } of info.referencedFiles)
      queue.push(path.resolve(path.dirname(fileName), reference));
    for (const { fileName: directive } of info.typeReferenceDirectives) {
      const resolved = ts.resolveTypeReferenceDirective(
        directive,
        fileName,
        options,
        host,
      ).resolvedTypeReferenceDirective;
      if (
        resolved?.resolvedFileName !== undefined &&
        !resolved.isExternalLibraryImport
      )
        queue.push(resolved.resolvedFileName);
    }
  }
  return reached;
};

/**
 * アプリを実行せず、指定した入口の種類をまとめた単一Programを構築する。
 * 型チェッカーは共有し、contextごとに入口から到達するファイルだけを見せる。
 */
const loadContexts = <Mode extends EntryMode>(
  directory: string,
  snapshot: Snapshot | undefined,
  modes: readonly Mode[],
) => {
  const root = path.resolve(directory);
  const gitFiles = snapshot
    ? [...snapshot.files].sort(compare)
    : listGitFiles(root);
  const gitFileSet = new Set(gitFiles);
  const relative = createPaths(root, gitFiles);
  // 設定とファイルの読み込みの診断は、どのcontextにも出す（どちらの入口が読んだかを区別しない）。
  const sharedDiagnostics: InventoryDiagnostic[] = [];
  const configContents = new Map<string, string>();
  const access = createFileAccess(root, relative, sharedDiagnostics);
  const physical = {
    ...ts.sys,
    readFile: access.readFile,
    fileExists: (file: string) =>
      access.isAllowed(file) && ts.sys.fileExists(file),
  };
  const system = snapshot
    ? createSnapshotSystem(
        root,
        { ...snapshot, files: gitFiles },
        snapshot.packages,
        (file) =>
          isPackageInput(file, access.manifestPath(path.resolve(file))) &&
          access.isAllowed(file),
      )
    : physical;
  const sourceFiles = gitFiles
    .filter((file) => file.startsWith('src/'))
    .filter((file) => {
      const absolute = path.join(root, file);
      // cached一覧には未stage削除も残るため、現在のsnapshotからは除く。
      return system.fileExists(absolute);
    });
  // Gitはdirectory symlink自体を返すため、範囲検査を入口判定より先に行う。
  const entriesOf = (mode: EntryMode) =>
    sourceFiles.filter(
      mode === 'storybook' ? isStorySourceEntry : isSourceEntry,
    );
  const config = readConfig(
    root,
    relative,
    sharedDiagnostics,
    configContents,
    access,
    system,
  );
  // tsconfigで未許可でも、GitにあるJS入口を黙って落とさず解析する。
  const compilerOptions = { ...config?.options, allowJs: true };
  const host = ts.createCompilerHost(compilerOptions, true);
  host.getCurrentDirectory = () => root;
  host.readFile = (file) => {
    const text = system.readFile(file);
    return text === undefined ? undefined : normalizeText(text);
  };
  host.fileExists = system.fileExists;
  if (snapshot) {
    host.directoryExists = system.directoryExists;
    host.getDirectories = system.getDirectories;
    if (system.realpath) host.realpath = system.realpath;
  }
  // 補助型の入口もGitを正本にし、buildが作るambient型を自動追加しない。
  // 実装からimport/referenceで到達する型は、hostで除外せずsnapshotへ残す。
  const declarations = (config?.fileNames ?? []).filter(
    (file) =>
      file.endsWith('.d.ts') &&
      (snapshot ? system.fileExists(file) : access.isAllowed(file)) &&
      gitFileSet.has(relative(file)),
  );
  const entries = new Map(modes.map((mode) => [mode, entriesOf(mode)]));
  const program = ts.createProgram({
    rootNames: [
      ...new Set(
        [...entries.values()].flat().map((file) => path.join(root, file)),
      ),
      ...declarations,
    ],
    options: compilerOptions,
    host,
  });
  const checker = program.getTypeChecker();
  const cache = ts.createModuleResolutionCache(
    root,
    (file) => host.getCanonicalFileName(file),
    compilerOptions,
  );
  const contextOf = (mode: Mode) => {
    const modeEntries = entries.get(mode) ?? [];
    const scope =
      modes.length === 1
        ? new Set(program.getSourceFiles())
        : collectReachable(program, host, compilerOptions, cache, [
            ...modeEntries.map((file) => path.join(root, file)),
            ...declarations,
          ]);
    const scopedFiles = program
      .getSourceFiles()
      .filter((sourceFile) => scope.has(sourceFile));
    const indexedFiles =
      mode === 'storybook'
        ? [
            ...new Set([
              ...modeEntries,
              ...scopedFiles
                .map(({ fileName }) => relative(fileName))
                .filter((file) => gitFileSet.has(file) && isSourceEntry(file)),
            ]),
          ].sort(compare)
        : modeEntries;
    const files = indexedFiles.flatMap((file) => {
      const sourceFile = program.getSourceFile(path.join(root, file));
      return sourceFile ? [{ path: file, sourceFile }] : [];
    });
    const contents = new Map(configContents);
    const diagnostics = [...sharedDiagnostics];
    for (const sourceFile of scopedFiles) {
      const file = relative(sourceFile.fileName);
      if (
        !isInside(root, sourceFile.fileName) ||
        file.startsWith('node_modules/')
      )
        continue;
      contents.set(file, normalizeText(sourceFile.text));
      for (const diagnostic of program.getSyntacticDiagnostics(sourceFile))
        diagnostics.push(
          createDiagnostic(diagnostic, 'SOURCE_PARSE_ERROR', root, relative),
        );
    }
    diagnostics.sort((left, right) =>
      compare(JSON.stringify(left), JSON.stringify(right)),
    );
    // 副作用のためにimportしたCSSは型の解決に現れないので、Gitにある実ファイルだけを中身ごと記録する。
    const assetFiles = new Set<string>();
    for (const { sourceFile } of files) {
      for (const statement of sourceFile.statements) {
        const asset = sideEffectAssetPath(
          statement,
          relative(sourceFile.fileName),
        );
        if (asset === undefined || !gitFileSet.has(asset)) continue;
        const text = system.readFile(path.join(root, asset));
        if (text === undefined) continue;
        contents.set(asset, normalizeText(text));
        assetFiles.add(asset);
      }
    }
    return {
      root,
      program,
      checker,
      files,
      /** そのcontextが見てよいプロジェクトのファイル（既定のlibと外部パッケージを除く）。 */
      projectFiles: scopedFiles.filter(isProjectSourceFile(program)),
      /** 副作用のためにimportした、Gitにある同じプロジェクトのCSS。 */
      assetFiles: assetFiles as ReadonlySet<string>,
      manifest: createManifest(contents),
      diagnostics,
    };
  };
  const contexts = modes.map(contextOf);
  // 到達の計算はProgramの読み込みと同じ規則で行うが、JSDocのimport型のように拾えない参照もある。
  // どのcontextにも入らないファイルは黙って解析から落ちるので、ここで止める。
  const covered = new Set(contexts.flatMap(({ projectFiles }) => projectFiles));
  const missing = program
    .getSourceFiles()
    .filter(isProjectSourceFile(program))
    .filter((sourceFile) => !covered.has(sourceFile))
    .map(({ fileName }) => relative(fileName));
  if (missing.length > 0)
    throw new Error(
      `入口からたどれないファイルをProgramが読み込みました: ${missing.join(', ')}`,
    );
  return contexts;
};

/** 1種類の入口だけでProgramを構築し、安定したsource snapshotと診断を返す。 */
export const loadSource = (
  directory: string,
  snapshot?: Snapshot,
  options: { entryMode?: EntryMode } = {},
) => {
  const [context] = loadContexts(directory, snapshot, [
    options.entryMode ?? 'product',
  ]);
  if (context === undefined) throw new Error('sourceを読み込めません。');
  return context;
};

/** productとstoryの入口を1つのProgramで読み、型チェッカーを共有した2つのcontextを返す。 */
export const loadProductAndStorySources = (
  directory: string,
  snapshot?: Snapshot,
) => {
  const [product, story] = loadContexts(directory, snapshot, [
    'product',
    'storybook',
  ]);
  if (product === undefined || story === undefined)
    throw new Error('sourceを読み込めません。');
  return [product, story] as const;
};

export type SourceContext = ReturnType<typeof loadSource>;
