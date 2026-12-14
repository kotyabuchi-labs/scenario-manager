import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (page: string) =>
  buildInventory(
    createSourceFixture({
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
