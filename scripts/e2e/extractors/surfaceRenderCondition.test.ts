import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (page: string) =>
  buildInventory(
    createSourceFixture({
      'node_modules/react/index.d.ts':
        'export declare function forwardRef<P>(render: (props: P, ref: unknown) => unknown): (props: P) => unknown;',
      'src/app/page.tsx': `
        import { isNil } from 'ramda';
        import { save, upload } from './actions';
        declare const opaque: { id: string } | undefined;
        ${page}
      `,
      'src/app/actions.ts':
        "'use server'; export async function save() {}; export async function upload() {}",
      'node_modules/ramda/index.d.ts':
        'export declare const isNil: (value: unknown) => value is null | undefined;',
    }),
  ).surfaceAnalysis;

/** 描画された操作の呼出先を、置いた部品のidごとに並べる。 */
const targetsByMount = (result: ReturnType<typeof inspect>) => {
  const sites = new Map(result.sites.map((site) => [site.id, site]));
  return result.bindings
    .map((binding) => [
      sites.get(binding.mountSiteIds[0] ?? '')?.locator.at(-1),
      binding.branches[0]?.resolution.kind === 'resolved'
        ? binding.branches[0].resolution.targetIds[0]
        : binding.branches[0]?.resolution.kind,
    ])
    .sort((a, b) => String(a).localeCompare(String(b)));
};

const modal = `
  type Target = { id: string };
  const Modal = ({ editTarget }: { editTarget?: Target }) => {
    const isEditMode = !isNil(editTarget);
    const canUpload = !isEditMode && editTarget !== null;
    return <section>
      <button id="save" onClick={save} />
      {canUpload && <button id="upload" onClick={upload} />}
    </section>;
  };
`;

describe('描画条件のisNil・否定・ローカルconst', () => {
  it('必ず値を渡す編集では、新規のときだけの操作を数えない', () => {
    const result = inspect(`${modal}
      export default function Page() {
        const target = { id: 'a' };
        return <>
          <Modal id="edit" editTarget={target} />
          <Modal id="create" />
        </>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(targetsByMount(result)).toEqual([
      ['id=create', 'action:src/app/actions.ts#save'],
      ['id=create', 'action:src/app/actions.ts#upload'],
      ['id=edit', 'action:src/app/actions.ts#save'],
    ]);
  });

  it('undefinedを含みうる値を渡したときは、両方の分岐を残す', () => {
    const result = inspect(`${modal}
      export default function Page() {
        return <Modal id="maybe" editTarget={opaque} />;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=maybe', 'action:src/app/actions.ts#save'],
      ['id=maybe', 'action:src/app/actions.ts#upload'],
    ]);
  });

  it('ramda以外のisNilは評価せず、両方の分岐を残す', () => {
    const result = inspect(`
      const isNilLocal = (value: unknown) => value == null;
      const Modal = ({ editTarget }: { editTarget?: { id: string } }) => {
        const isEditMode = !isNilLocal(editTarget);
        return <section>{!isEditMode && <button id="upload" onClick={upload} />}</section>;
      };
      export default function Page() {
        return <Modal id="edit" editTarget={{ id: 'a' }} />;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=edit', 'action:src/app/actions.ts#upload'],
    ]);
  });
});

describe('構文で決まる値の真偽', () => {
  const field = `
    const Field = ({ id, children }: { id?: string; children: unknown }) => {
      if (!isNil(id)) return <label htmlFor={id}>{children}</label>;
      return <fieldset><button id="group" onClick={upload} />{children}</fieldset>;
    };
  `;

  it('JSX属性の文字列リテラルは、isNilで偽になる', () => {
    const result = inspect(`${field}
      export default function Page() {
        return <Field id="name"><button id="inner" onClick={save} /></Field>;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=name', 'action:src/app/actions.ts#save'],
    ]);
  });

  // 実物の Input と同じく forwardRef で包む（省いた props を偽と読むのは forwardRef の中だけ）。
  const input = `
    import { forwardRef } from 'react';
    const Input = forwardRef<{ prefix?: unknown; onCommit: () => void }>(
      ({ prefix, onCommit }, ref) => {
        if (!prefix) return <input id="bare" onChange={onCommit} />;
        return <div>{prefix}<input id="grouped" onChange={onCommit} /></div>;
      },
    );
  `;

  it('JSX要素を渡したpropsは真になり、渡さないときの分岐を数えない', () => {
    const result = inspect(`${input}
      export default function Page() {
        return <>
          <Input id="icon" prefix={<span />} onCommit={save} />
          <Input id="plain" onCommit={upload} />
        </>;
      }
    `);
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    expect(
      result.bindings
        .map((binding) => [
          sites.get(binding.mountSiteIds[0] ?? '')?.locator.at(-1),
          sites.get(binding.siteId)?.locator.at(-1),
        ])
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual([
      ['id=icon', 'id=grouped'],
      ['id=plain', 'id=bare'],
    ]);
  });

  it('値が分からないpropsは、両方の分岐を残す', () => {
    const result = inspect(`${input}
      declare const icon: unknown;
      export default function Page() {
        return <Input id="maybe" prefix={icon} onCommit={save} />;
      }
    `);
    expect(result.bindings).toHaveLength(2);
  });
});

describe('リテラル型の比較', () => {
  const group = `
    type Group = 'scheduled' | 'unscheduled' | 'recruiting';
    const Section = ({ group }: { group: Group }) => {
      const isScheduled = group === 'scheduled';
      return <section>{isScheduled ? <button id="empty" onClick={upload} /> : <button id="row" onClick={save} />}</section>;
    };
  `;

  it('渡した値の型に比べる値が無ければ偽、それだけなら真、ほかも含むなら両方を残す', () => {
    const result = inspect(`${group}
      declare const flag: boolean;
      const pickOther = () => (flag ? 'unscheduled' : 'recruiting') as const;
      const pickOnly = () => 'scheduled' as const;
      const pickAny = (): Group => (flag ? 'scheduled' : 'recruiting');
      export default function Page() {
        const other = pickOther();
        const only = pickOnly();
        const either = pickAny();
        return <>
          <Section id="other" group={other} />
          <Section id="only" group={only} />
          <Section id="either" group={either} />
        </>;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=either', 'action:src/app/actions.ts#save'],
      ['id=either', 'action:src/app/actions.ts#upload'],
      ['id=only', 'action:src/app/actions.ts#upload'],
      ['id=other', 'action:src/app/actions.ts#save'],
    ]);
  });

  it('declareした値のプロパティの型では比較を決めない', () => {
    const result = inspect(`${group}
      declare const data: { group: 'unscheduled' };
      export default function Page() {
        return <Section id="declared" group={data.group} />;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=declared', 'action:src/app/actions.ts#save'],
      ['id=declared', 'action:src/app/actions.ts#upload'],
    ]);
  });
});

describe('propsのobjectの分割代入', () => {
  const card = `
    type Item = { itemId?: string; name: string };
    const Card = ({ item }: { item: Item }) => {
      const { itemId } = item;
      const isPreview = isNil(itemId);
      return <article>{isPreview ? <button id="draft" onClick={upload} /> : <button id="open" onClick={save} />}</article>;
    };
  `;

  it('その場で書いたobjectにキーが無ければ省略、あればその値で分岐を決める', () => {
    const result = inspect(`${card}
      declare const data: Item;
      export default function Page() {
        return <>
          <Card id="preview" item={{ name: 'a' }} />
          <Card id="real" item={{ itemId: 'x', name: 'a' }} />
          <Card id="data" item={data} />
        </>;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=data', 'action:src/app/actions.ts#save'],
      ['id=data', 'action:src/app/actions.ts#upload'],
      ['id=preview', 'action:src/app/actions.ts#upload'],
      ['id=real', 'action:src/app/actions.ts#save'],
    ]);
  });

  it('spreadを含むobjectは、キーが無くても省略と決めない', () => {
    const result = inspect(`${card}
      declare const rest: Partial<Item>;
      export default function Page() {
        return <Card id="spread" item={{ name: 'a', ...rest }} />;
      }
    `);
    expect(targetsByMount(result)).toEqual([
      ['id=spread', 'action:src/app/actions.ts#save'],
      ['id=spread', 'action:src/app/actions.ts#upload'],
    ]);
  });
});
