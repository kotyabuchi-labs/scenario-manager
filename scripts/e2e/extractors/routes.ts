import { isNil } from 'ramda';

import type { InventoryDiagnostic, InventoryNode } from '../inventorySchema';

const APP_PREFIX = 'src/app/';
const ROUTE_KINDS = new Map<string, InventoryNode['kind']>([
  ['page', 'page'],
  ['route', 'route'],
  ['layout', 'layout'],
  ['default', 'default'],
  ['loading', 'loading'],
  ['error', 'error'],
  ['template', 'template'],
  ['not-found', 'not-found'],
  ['global-error', 'global-error'],
]);
// 長いmatcherを先に判定する。深さはgroup/slotを除いたURLのsegment数。
const INTERCEPTION_MARKERS = [
  { prefix: '(..)(..)', levels: 2 },
  { prefix: '(.)', levels: 0 },
  { prefix: '(..)', levels: 1 },
  { prefix: '(...)', levels: null },
];

/** Next.js の側で Hono の API を受ける口。API の入口は Hono の登録（honoRoutes.ts）から数える。 */
const HONO_RECEIVER = 'src/app/api/[...path]/route.ts';
const MOVED_SCREEN =
  /^(src\/app\/(?:.+\/)?(?:page|layout|loading|error))\.spa\.tsx$/u;
/**
 * layout・loading・error は、まだ移していない画面が同じフォルダーの下に残っている間だけ、新旧の両方に置ける。
 * 操作は Next.js の側で1回だけ数える。画面そのもの（page）は、移した PR で Next.js の側を消す。
 */
const isStillUsed = (original: string, files: ReadonlySet<string>) => {
  const folder = original.slice(0, original.lastIndexOf('/') + 1);
  return (
    original !== `${folder}page.tsx` &&
    [...files].some(
      (file) => file.startsWith(folder) && file.endsWith('/page.tsx'),
    )
  );
};

/**
 * Next.js から移した画面（`page.spa.tsx` など）を、移す前のファイル名で呼ぶ。ID を変えないため。
 * 移す前のファイルが残っている間は、同じ ID が2つできないよう、実際の名前のままにする。
 */
export const routeFileName = (file: string, files: ReadonlySet<string>) => {
  const original = file.replace(MOVED_SCREEN, '$1.tsx');
  return files.has(original) ? file : original;
};

type RouteExtraction = {
  nodes: InventoryNode[];
  diagnostics: InventoryDiagnostic[];
};

/** POSIX形式のsource一覧から入口を抽出する。アプリのimportやファイル読込は行わない。 */
export const extractRoutes = (files: readonly string[]): RouteExtraction => {
  const nodes: InventoryNode[] = [];
  const diagnostics: InventoryDiagnostic[] = [];

  const inputs = new Set(files);
  for (const actual of [...inputs].sort()) {
    const file = routeFileName(actual, inputs);
    if (!file.startsWith(APP_PREFIX) || file === HONO_RECEIVER) continue;
    if (MOVED_SCREEN.test(file)) {
      const original = file.replace(MOVED_SCREEN, '$1.tsx');
      if (!isStillUsed(original, inputs))
        diagnostics.push({
          code: 'route.duplicate-screen',
          message: `移した画面は、同じ変更で ${original} を消してください。`,
          severity: 'error',
          source: { file: actual, line: 1, column: 1 },
        });
      continue;
    }
    const parts = file.slice(APP_PREFIX.length).split('/');
    const filename = parts.pop() ?? '';
    const extensionIndex = filename.lastIndexOf('.');
    const kind = ROUTE_KINDS.get(filename.slice(0, extensionIndex));
    if (!kind || parts.some((part) => part.startsWith('_'))) continue;

    const source = { file: actual, line: 1, column: 1 };
    const slots: string[] = [];
    const segments: string[] = [];
    let isIntercepted = false;
    let hasError = false;
    const diagnose = (code: string, message: string) => {
      hasError = true;
      diagnostics.push({ code, message, severity: 'error', source });
    };

    if (!/\.(tsx?|jsx?)$/.test(filename)) {
      diagnose(
        'route.unsupported-extension',
        '未対応のルートファイル拡張子です。',
      );
    }

    for (const part of parts) {
      if (!part || part === '.' || part === '..' || part.includes('\\')) {
        diagnose('route.invalid-path', '正規化されたPOSIX相対パスが必要です。');
        continue;
      }
      if (part.startsWith('@')) {
        if (/^@[^@()[\]\\]+$/.test(part)) slots.push(part.slice(1));
        else diagnose('route.invalid-slot', 'slot名を解釈できません。');
        continue;
      }

      let segment = part;
      const marker = INTERCEPTION_MARKERS.find(({ prefix }) =>
        part.startsWith(prefix),
      );
      if (marker) {
        if (isIntercepted) {
          diagnose(
            'route.unsupported-interception',
            '複数のinterception matcherを含む経路は未対応です。',
          );
        }
        isIntercepted = true;
        segment = part.slice(marker.prefix.length);
        if (marker.levels === null) segments.length = 0;
        else if (segments.length < marker.levels) {
          diagnose(
            'route.invalid-interception',
            'interceptionがルートより上を参照しています。',
          );
        } else segments.splice(segments.length - marker.levels, marker.levels);
      } else if (/^\([^()]+\)$/.test(part)) {
        // groupの文脈はsource.fileに保持し、URLには加えない。
        continue;
      }

      const dynamic = segment.match(/^\[([^.[\]][^[\]]*)\]$/);
      const catchAll = segment.match(/^\[\.\.\.([^.[\]][^[\]]*)\]$/);
      const optionalCatchAll = segment.match(
        /^\[\[\.\.\.([^.[\]][^[\]]*)\]\]$/,
      );
      const hasBrackets = /[[\]]/.test(segment);
      if (
        !segment ||
        segment.startsWith('(') ||
        segment.startsWith('@') ||
        (hasBrackets && !dynamic && !catchAll && !optionalCatchAll)
      ) {
        diagnose(
          'route.invalid-segment',
          'ルートsegmentの規約を解釈できません。',
        );
        continue;
      }
      // Nextが公開ルートの先頭underscoreに使用するエスケープを復元する。
      segment = segment.replace(/%5f/gi, '_');
      if (/[?#%]/.test(segment)) {
        diagnose(
          'route.unsupported-segment',
          'エスケープまたはURL区切りを含むsegmentは未対応です。',
        );
      }
      segments.push(segment);
    }

    const parameterNames = new Set<string>();
    for (const [index, segment] of segments.entries()) {
      if (segment.startsWith('[...') || segment.startsWith('[[...')) {
        if (index !== segments.length - 1) {
          diagnose(
            'route.invalid-catch-all',
            'catch-allの後にURL segmentを配置できません。',
          );
        }
      }
      if (segment.startsWith('[')) {
        const name = segment
          .replace(/^\[\[?(?:\.\.\.)?/, '')
          .replace(/\]\]?$/, '');
        if (parameterNames.has(name)) {
          diagnose(
            'route.duplicate-parameter',
            '同じ動的parameter名が経路内で重複しています。',
          );
        }
        parameterNames.add(name);
      }
    }

    nodes.push({
      id: `${kind}:${file}`,
      kind,
      source,
      slots,
      navigation: isIntercepted ? 'intercepted' : 'direct',
      ...(!hasError ? { url: `/${segments.join('/')}` } : {}),
    });
  }
  return { nodes, diagnostics };
};

export const DYNAMIC_ROUTE_SEGMENT = '\u0000';

/** 評価した pathname ごとに、一意な直接ページが存在する場合だけ辺の端点を返す。 */
export const matchHrefRoutes = (
  paths: readonly string[],
  nodes: readonly InventoryNode[],
) => {
  const targets = new Set<string>();
  for (const path of paths) {
    const pattern = path.split('/');
    const matched = nodes.filter(({ kind, navigation, url }) => {
      if (kind !== 'page' || navigation === 'intercepted' || isNil(url))
        return false;
      const segments = url.split('/');
      return (
        segments.length === pattern.length &&
        segments.every((segment, position) =>
          pattern[position] === DYNAMIC_ROUTE_SEGMENT
            ? /^\[[^.[\]]+\]$/u.test(segment)
            : segment === pattern[position],
        )
      );
    });
    const target = matched.length === 1 ? matched[0] : undefined;
    if (isNil(target)) return undefined;
    targets.add(target.id);
  }
  return [...targets];
};

export type { RouteExtraction };
