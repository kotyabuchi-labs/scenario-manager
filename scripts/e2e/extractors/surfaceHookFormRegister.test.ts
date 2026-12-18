import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const rhf = `type ChangeHandler = (event: { target: unknown }) => Promise<void | boolean>;
export type UseFormRegisterReturn = { onChange: ChangeHandler; onBlur: ChangeHandler; ref: (instance: unknown) => void; name: string; min?: string | number; max?: string | number; maxLength?: number; minLength?: number; pattern?: string; required?: boolean; disabled?: boolean };
export type UseFormReturn = { register: (name: string) => UseFormRegisterReturn; handleSubmit: unknown };
export declare function useForm(): UseFormReturn;`;

const events = (source: string) => {
  const result = buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'node_modules/react-hook-form/index.d.ts': rhf,
    }),
  ).surfaceAnalysis;
  return result.bindings
    .map((binding) => {
      const site = result.sites.find(({ id }) => id === binding.siteId);
      return site?.kind === 'mount' ? undefined : site?.event;
    })
    .sort();
};

describe('React Hook Form の register を spread した入力欄', () => {
  it.each([
    [
      '分割代入した register',
      `import { useForm } from 'react-hook-form';
      export default function Page() {
        const { register } = useForm();
        return <input {...register('title')} />;
      }`,
    ],
    [
      'useForm の戻り値のメソッドの register',
      `import { useForm } from 'react-hook-form';
      export default function Page() {
        const form = useForm();
        return <input {...form.register('title')} />;
      }`,
    ],
    [
      'register の結果から ref を除いた残り',
      `import { useForm } from 'react-hook-form';
      export default function Page() {
        const { register } = useForm();
        const { ref, ...field } = register('title');
        return <textarea {...field} ref={ref} />;
      }`,
    ],
    [
      '残りの props を入力欄に渡す部品を経由した register',
      `import { useForm } from 'react-hook-form';
      const Field = ({ label, ...rest }) => <label>{label}<input {...rest} /></label>;
      export default function Page() {
        const { register } = useForm();
        return <Field label="題名" {...register('title')} />;
      }`,
    ],
  ])('%sは、register が渡す onChange の操作だけを作る', (_, source) => {
    expect(events(source)).toEqual(['change']);
  });

  it('register の結果から onChange を除いた残りは、操作を作らない', () => {
    expect(
      events(`
      import { useForm } from 'react-hook-form';
      export default function Page() {
        const { register } = useForm();
        const { onChange, ...field } = register('title');
        return <input {...field} />;
      }`),
    ).toEqual([]);
  });

  it.each([
    [
      'register を optional call で呼ぶ',
      `const { register } = useForm();
        return <input {...register?.('title')} />;`,
    ],
    [
      '書き換えうる let の register',
      `let { register } = useForm();
        return <input {...register('title')} />;`,
    ],
    [
      'useForm の戻り値の register に書き込む',
      `const form = useForm();
        form.register = (name) => ({ onClick() {}, name });
        return <input {...form.register('title')} />;`,
    ],
    [
      'let で受けた register の結果の残り',
      `const { register } = useForm();
        let { ref, ...field } = register('title');
        return <input {...field} ref={ref} />;`,
    ],
    [
      '計算したキーで分けた register の結果の残り',
      `const { register } = useForm();
        const { ['ref']: ref, ...field } = register('title');
        return <input {...field} ref={ref} />;`,
    ],
  ])('%sときは、中身の分からない spread のまま扱う', (_, body) => {
    expect(
      events(`
      import { useForm } from 'react-hook-form';
      export default function Page() {
        ${body}
      }`),
    ).toContain('click');
  });

  it('register の結果の残りを JSX の spread 以外でも使うと、中身の分からない spread のまま扱う', () => {
    expect(
      events(`
      import { useForm } from 'react-hook-form';
      export default function Page() {
        const { register } = useForm();
        const { ref, ...field } = register('title');
        Object.assign(field, { onClick: () => {} });
        return <input {...field} ref={ref} />;
      }`),
    ).toContain('click');
  });

  it('register の結果の残りを短縮したプロパティで渡すと、中身の分からない spread のまま扱う', () => {
    expect(
      events(`
      import { useForm } from 'react-hook-form';
      declare function attach(value: { field: object }): void;
      export default function Page() {
        const { register } = useForm();
        const { ref, ...field } = register('title');
        attach({ field });
        return <input {...field} ref={ref} />;
      }`),
    ).toContain('click');
  });

  it('react-hook-form でない register の spread は、中身の分からない spread のまま扱う', () => {
    expect(
      events(`
      declare function useForm(): { register: (name: string) => { onChange(): void } };
      export default function Page() {
        const { register } = useForm();
        return <input {...register('title')} />;
      }`),
    ).toContain('click');
  });
});
