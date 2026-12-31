import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const rhf = `type ChangeHandler = (event: { target: unknown }) => Promise<void | boolean>;
export type UseFormRegisterReturn = { onChange: ChangeHandler; onBlur: ChangeHandler; ref: (instance: unknown) => void; name: string; min?: string | number; max?: string | number; maxLength?: number; minLength?: number; pattern?: string; required?: boolean; disabled?: boolean };
export type UseFormReturn = { register: (name: string, options?: { required?: boolean; onChange?: (event: unknown) => void; onBlur?: () => void }) => UseFormRegisterReturn; handleSubmit: unknown };
export declare function useForm(): UseFormReturn;
export declare function useFormContext(): UseFormReturn;
export type ControllerRenderProps = { onChange: (...event: unknown[]) => void; onBlur: () => void; value: string; disabled?: boolean; name: string; ref: (instance: unknown) => void };
export declare function useController(props: { name: string; rules?: { onChange?: () => void } }): { field: ControllerRenderProps; fieldState: unknown };
export declare function Controller(props: { name: string; rules?: { onChange?: () => void }; render: (props: { field: ControllerRenderProps }) => unknown }): unknown;`;

const analyze = (source: string) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': source,
      'node_modules/react-hook-form/index.d.ts': rhf,
    }),
  ).surfaceAnalysis;

const events = (source: string) => {
  const result = analyze(source);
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
    [
      'useFormContext から分割代入した register',
      `import { useFormContext } from 'react-hook-form';
      export default function Page() {
        const { register } = useFormContext();
        return <input {...register('title')} />;
      }`,
    ],
    [
      'useFormContext の戻り値のメソッドの register',
      `import { useFormContext } from 'react-hook-form';
      export default function Page() {
        const form = useFormContext();
        return <input {...form.register('title')} />;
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

  it('react-hook-form でない useFormContext の register の spread は、中身の分からない spread のまま扱う', () => {
    expect(
      events(`
      declare function useFormContext(): { register: (name: string) => { onChange(): void } };
      export default function Page() {
        const { register } = useFormContext();
        return <input {...register('title')} />;
      }`),
    ).toContain('click');
  });
});

describe('React Hook Form の Controller の field を spread した入力欄', () => {
  it.each([
    [
      'useController の field',
      `const { field } = useController({ name: 'typed' });
        return <input {...field} />;`,
    ],
    [
      'useController の field の値を読み、ref を呼ぶ',
      `const { field } = useController({ name: 'typed' });
        const empty = field.value === '';
        return <input {...field} ref={(node) => field.ref(node)} aria-invalid={empty} />;`,
    ],
    [
      'Controller の render が受け取る field',
      `return <Controller name="typed" render={({ field }) => <input {...field} />} />;`,
    ],
  ])('%s は、変更の操作だけを作る', (_, body) => {
    expect(
      events(`
      import { Controller, useController } from 'react-hook-form';
      export default function Page() {
        ${body}
      }`),
    ).toEqual(['change']);
  });

  it.each([
    [
      'field に書き込む',
      `const { field } = useController({ name: 'typed' });
        Object.assign(field, { onClick() {} });
        return <input {...field} />;`,
    ],
    [
      'field のプロパティに書き込む',
      `const { field } = useController({ name: 'typed' });
        field.onClick = () => {};
        return <input {...field} />;`,
    ],
  ])('%sときは、中身の分からない spread のまま扱う', (_, body) => {
    expect(
      events(`
      import { useController } from 'react-hook-form';
      export default function Page() {
        ${body}
      }`),
    ).toContain('click');
  });

  it('react-hook-form でない useController の field は、中身の分からない spread のまま扱う', () => {
    expect(
      events(`
      declare function useController(props: { name: string }): { field: { onChange: () => void } };
      export default function Page() {
        const { field } = useController({ name: 'typed' });
        return <input {...field} />;
      }`),
    ).toContain('click');
  });
});

describe('React Hook Form が渡す変更の処理の到達先', () => {
  const inspect = (body: string) => {
    const result = analyze(`
      import { Controller, useController, useForm, useFormContext } from 'react-hook-form';
      const save = async () => { await fetch('/save'); };
      const Field = ({ label, ...rest }) => <label>{label}<input {...rest} /></label>;
      export default function Page() {
        ${body}
      }`);
    return result.bindings.map(({ branches }) =>
      branches.map(({ resolution }) => resolution.kind),
    );
  };

  it.each([
    [
      'useForm の register',
      `const { register } = useForm();
        return <input {...register('title')} />;`,
    ],
    [
      'useFormContext の register',
      `const { register } = useFormContext();
        return <input {...register('title')} />;`,
    ],
    [
      '部品を経由した register',
      `const { register } = useForm();
        return <Field label="題名" {...register('title')} />;`,
    ],
    [
      'register の結果から ref を除いた残り',
      `const { register } = useForm();
        const { ref, ...field } = register('title');
        return <input {...field} ref={ref} />;`,
    ],
    [
      'rules の無い useController の field',
      `const { field } = useController({ name: 'typed' });
        return <input {...field} />;`,
    ],
  ])('%sは、フォームの状態を変えるだけの処理として読む', (_, body) => {
    expect(inspect(body)).toEqual([['local']]);
  });

  it.each([
    ['直接の spread', `return <input {...register('title', OPTIONS)} />;`],
    [
      '結果から ref を除いた残り',
      `const { ref, ...field } = register('title', OPTIONS);
        return <input {...field} ref={ref} />;`,
    ],
  ])('register に独自の指定を渡したときは、未解決のまま残す（%s）', (_, body) => {
    expect(
      inspect(`
        const { register } = useForm();
        ${body.replace('OPTIONS', '{ onChange: () => save() }')}`),
    ).toEqual([['unresolved']]);
  });

  it.each([
    [
      'useController',
      `const { field } = useController({ name: 'typed', rules: { onChange: () => save() } });
        return <input {...field} />;`,
    ],
    [
      'useController（引数を変数で渡す）',
      `const options = { name: 'typed', rules: { onChange: () => save() } };
        const { field } = useController(options);
        return <input {...field} />;`,
    ],
    [
      'useController（引数に spread がある）',
      `const extra = { rules: { onChange: () => save() } };
        const { field } = useController({ name: 'typed', ...extra });
        return <input {...field} />;`,
    ],
    [
      'Controller',
      `return <Controller name="typed" rules={{ onChange: () => save() }} render={({ field }) => <input {...field} />} />;`,
    ],
  ])('%s の rules に独自の処理を渡したときは、未解決のまま残す', (_, body) => {
    expect(inspect(body)).toEqual([['unresolved']]);
  });

  it('register の引数を spread で渡したときは、未解決のまま残す', () => {
    expect(
      inspect(`
        const { register } = useForm();
        const args = ['title', { onChange: () => save() }];
        return <input {...register(...args)} />;`),
    ).toEqual([['unresolved']]);
  });
});
