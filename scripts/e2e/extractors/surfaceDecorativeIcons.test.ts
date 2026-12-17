import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractRoutes } from './routes';
import { productSurfaceRoots } from './surfaceRoots';
import { extractSurfaces } from './surfaces';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const packageName = '@phosphor-icons/react';
const packagePath = 'node_modules/@phosphor-icons/react';
const readPackage = (file: string) =>
  readFileSync(join(process.cwd(), packagePath, file), 'utf8');
const packageManifest = readPackage('package.json');
const iconDeclaration = readPackage('dist/ssr/ArrowLeft.d.ts');

const inspect = (tsx: string, files: Record<string, string> = {}) => {
  const context = createSourceFixture({
    'src/app/page.tsx': tsx,
    ...files,
    [`${packagePath}/package.json`]: packageManifest,
    [`${packagePath}/dist/index.d.ts`]: 'export * from "./ssr/ArrowLeft";',
    [`${packagePath}/dist/ssr/index.d.ts`]: [
      'export * from "./ArrowLeft";',
      'export { default as SSRBase } from "../lib/SSRBase";',
    ].join('\n'),
    [`${packagePath}/dist/ssr/ArrowLeft.d.ts`]: iconDeclaration,
    [`${packagePath}/dist/lib/types.d.ts`]:
      'export type Icon = (props: unknown) => unknown;',
    [`${packagePath}/dist/lib/SSRBase.d.ts`]:
      'import type { Icon } from "./types"; declare const Base: Icon; export default Base;',
  });
  const index = createSourceIndex(context);
  const routes = extractRoutes(context.files.map(({ path }) => path));
  const { roots } = productSurfaceRoots(context, index, routes.nodes);
  return extractSurfaces({ context, index, roots });
};

const pandaStyles = {
  'styled-system/css/index.d.ts': 'export { css } from "./css";',
  'styled-system/css/css.d.ts':
    'export declare const css: (rules: object) => string;',
  'src/app/styles.ts': `
    import { css } from '../../styled-system/css';
    export const warningIcon = css({ flexShrink: '0', marginTop: '0.5' });
  `,
};
const arrow = "import { ArrowLeft } from '@phosphor-icons/react/ssr';";
const arrowWithStyles = `${arrow} import * as styles from './styles';`;

describe('Phosphorの固定SSRアイコンを描画として扱う', () => {
  it('実Panda由来の静的exportを使う装飾SVGだけ認定し、親の操作を維持する', () => {
    const result = inspect(
      `
      ${arrowWithStyles}
      export default function Page() {
        return <button onClick={save}>
          <ArrowLeft className={styles.warningIcon} aria-hidden />
        </button>;
      }
    `,
      pandaStyles,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ value }) => value.kind)).toEqual(['bound']);
  });

  it.each([
    ['手書きクラス', 'export const warningIcon = "literal";'],
    ['外部型', 'export declare const warningIcon: string;'],
    [
      'ローカルcss',
      'const css = () => "fake"; export const warningIcon = css({});',
    ],
    [
      '外部データ',
      "import { css } from '../../styled-system/css'; declare const value: string; export const warningIcon = css({ color: value });",
    ],
    [
      '動的キー',
      "import { css } from '../../styled-system/css'; const key = 'color'; export const warningIcon = css({ [key]: 'red' });",
    ],
    [
      'ルールspread',
      "import { css } from '../../styled-system/css'; const rules = {}; export const warningIcon = css({ ...rules });",
    ],
    [
      '型専用css',
      "import type { css } from '../../styled-system/css'; export const warningIcon = css({});",
    ],
  ])('%sをPandaの静的クラスとみなさない', (_name, stylesheet) => {
    const result = inspect(
      `
      ${arrowWithStyles}
      export default function Page() {
        return <ArrowLeft className={styles.warningIcon} aria-hidden />;
      }
    `,
      { ...pandaStyles, 'src/app/styles.ts': stylesheet },
    );
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
  });

  it.each([
    ['未装飾', arrowWithStyles, '', ''],
    ['refつき', arrowWithStyles, '', 'aria-hidden ref={register}'],
    ['イベントつき', arrowWithStyles, '', 'aria-hidden onClick={hidden}'],
    ['spreadつき', arrowWithStyles, '', 'aria-hidden {...unknown}'],
    [
      'namespace差し替え',
      arrowWithStyles,
      'styles.warningIcon = other;',
      'aria-hidden',
    ],
    ['namespaceのescape', arrowWithStyles, 'borrow(styles);', 'aria-hidden'],
    [
      '型専用namespace',
      `${arrow} import type * as styles from './styles';`,
      '',
      'aria-hidden',
    ],
  ])('%sはclassNameの由来にかかわらず未解決にする', (_name, imports, statements, attributes) => {
    const result = inspect(
      `
      ${imports}
      ${statements}
      export default function Page() {
        return <ArrowLeft className={styles.warningIcon} ${attributes} />;
      }
    `,
      pandaStyles,
    );
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.candidates).toEqual([]);
  });

  it('確認済みのSSR実装にのみ適用する', () => {
    expect(JSON.parse(packageManifest)).toMatchObject({
      name: packageName,
      version: '2.1.10',
    });
  });

  it('同名exportとIcon exportの装飾属性だけを処理し、親の操作を保持する', () => {
    const result =
      inspect(`import { ArrowLeft as Back, ArrowLeftIcon } from '@phosphor-icons/react/ssr';
export default function Page() {
  return <button onClick={save}>
    <Back size={18} aria-hidden weight="bold" />
    <ArrowLeftIcon size="16" aria-hidden={true} mirrored={false} className="icon" />
  </button>;
}`);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ value }) => value.kind)).toEqual(['bound']);
  });

  it('条件式・リテラルのunion・数値式の装飾属性を読む', () => {
    const result = inspect(`
      ${arrow}
      declare const selected: boolean;
      declare const weight: 'regular' | 'bold';
      declare const width: number;
      export default function Page() {
        return <button onClick={save}>
          <ArrowLeft aria-hidden color={selected ? 'red' : 'blue'}
            weight={weight} size={width * 2} />
        </button>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.candidates.map(({ value }) => value.kind)).toEqual(['bound']);
  });

  it.each([
    ['条件式の片側が描画要素', "color={selected ? 'red' : <span />}"],
    ['許可されないweightのunion', 'weight={weight}'],
    ['数値sizeの代わりに未知の文字列', "size={width + 'px'}"],
  ])('%sは未解決にする', (_name, attribute) => {
    const result = inspect(`
      ${arrow}
      declare const selected: boolean;
      declare const weight: 'regular' | 'invalid';
      declare const width: number;
      export default function Page() {
        return <ArrowLeft aria-hidden ${attribute} />;
      }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.candidates).toEqual([]);
  });

  it.each([
    '<ArrowLeft><button onClick={hidden} /></ArrowLeft>',
    '<ArrowLeft children={unknownChildren} />',
    '<ArrowLeft {...props} aria-hidden />',
    '<ArrowLeft className={decorate()} />',
    '<ArrowLeft color={<button onClick={hidden} />} />',
    '<ArrowLeft alt="戻る" />',
    '<ArrowLeft onClick={doSomething} />',
    '<ArrowLeft onClickCapture={doSomething} />',
    '<ArrowLeft ref={register} />',
    '<ArrowLeft as={Unknown} />',
    '<ArrowLeft dangerouslySetInnerHTML={unsafe} />',
    '<SSRBase />',
  ])('転送や外部の描画を隠す %s は報告に残す', (jsx) => {
    const result =
      inspect(`import { ArrowLeft, SSRBase } from '@phosphor-icons/react/ssr';
export default function Page() { return ${jsx}; }`);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.candidates).toEqual([]);
  });

  it.each([
    "import type { ArrowLeft } from '@phosphor-icons/react/ssr';",
    "import { type ArrowLeft } from '@phosphor-icons/react/ssr';",
    "import { ArrowLeft } from '@phosphor-icons/react';",
    "import { ArrowLeft as RealIcon } from '@phosphor-icons/react/ssr'; declare const ArrowLeft: unknown;",
    "import { ArrowLeft as RealIcon } from '@phosphor-icons/react/ssr'; const ArrowLeft = RealIcon;",
  ])('同名や型専用importでは確定しない: %s', (declaration) => {
    const result = inspect(`${declaration}
export default function Page() { return <ArrowLeft aria-hidden />; }`);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.candidates).toEqual([]);
  });
});
