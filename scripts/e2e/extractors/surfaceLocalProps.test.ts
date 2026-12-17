import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { buildInventory } from '../inventory';

const inspect = (page: string) =>
  buildInventory(
    createSourceFixture({
      'src/app/page.tsx': `
      import { confirm, cancel } from './actions';
      ${page}
    `,
      'src/app/actions.ts':
        "'use server'; export async function confirm() {}; export async function cancel() {}",
    }),
  ).surfaceAnalysis;

const expectHandlers = (
  result: ReturnType<typeof inspect>,
  expected: readonly (readonly [string, string, string])[],
) => {
  expect(result.diagnostics).toEqual([]);
  const sites = new Map(result.sites.map((site) => [site.id, site]));
  const handlers = result.bindings.flatMap((binding) =>
    binding.branches.map(({ resolution }) => [
      sites.get(binding.mountSiteIds[0] ?? '')?.locator.at(-1),
      sites.get(binding.siteId)?.tag,
      resolution.kind === 'resolved' ? resolution.targetIds : resolution.kind,
    ]),
  );
  expect(handlers).toHaveLength(expected.length);
  expect(handlers).toEqual(
    expect.arrayContaining(
      expected.map(([mount, tag, action]) => [
        `id=${mount}`,
        tag,
        [`action:src/app/actions.ts#${action}`],
      ]),
    ),
  );
};

describe('mountごとに決まる見出し要素', () => {
  const header = `
    type Props = { level?: 'h1' | 'h2'; onClick: () => void; id: string };
    const Header = ({ level: Title = 'h2', onClick }: Props) => <Title onClick={onClick} />;
  `;

  it('既定値とmountのリテラルからそれぞれの要素を読む', () => {
    const result = inspect(`
      ${header}
      export default function Page() {
        return <>
          <Header id="default" onClick={confirm} />
          <Header id="literal" level="h1" onClick={cancel} />
        </>;
      }
    `);
    expectHandlers(result, [
      ['default', 'intrinsic:h2', 'confirm'],
      ['literal', 'intrinsic:h1', 'cancel'],
    ]);
  });

  it('供給値が型のunionだけなら描画要素を確定しない', () => {
    const result = inspect(`
      ${header}
      declare const heading: 'h1' | 'h2';
      export default function Page() {
        return <Header id="unknown" level={heading} onClick={confirm} />;
      }
    `);
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_UNRESOLVED_COMPONENT',
    ]);
    expect(result.bindings).toEqual([]);
  });

  it('供給元の条件がmountで決まる場合に限って要素を読む', () => {
    const result = inspect(`
      ${header}
      const Panel = ({ compact, run }: { id: string; compact: boolean; run: () => void }) =>
        <Header id="heading" level={compact ? 'h2' : 'h1'} onClick={run} />;
      export default function Page() {
        return <>
          <Panel id="compact" compact={true} run={confirm} />
          <Panel id="full" compact={false} run={cancel} />
        </>;
      }
    `);
    expectHandlers(result, [
      ['compact', 'intrinsic:h2', 'confirm'],
      ['full', 'intrinsic:h1', 'cancel'],
    ]);
  });
});

describe('ローカルconstで分割代入したpropsの描画と操作', () => {
  it('供給元frameから3種類のtone・fallback・操作を対応付ける', () => {
    const result = inspect(`
      const Dialog = (props) => {
        const { tone, onConfirm: approved, onCancel: dismissed, label = '次へ' } = props;
        const critical = tone === 'critical';
        return <section>
          {critical ? <form onSubmit={approved} /> : null}
          <button id="approve" onClick={critical ? undefined : () => approved()}>{label}</button>
          <button id="dismiss" onClick={dismissed}>戻る</button>
        </section>;
      };
      export default function Page() {
        return <>
          <Dialog id="positive" tone="positive" onConfirm={confirm} onCancel={cancel} />
          <Dialog id="negative" tone="negative" onConfirm={confirm} onCancel={cancel} />
          <Dialog id="critical" tone="critical" onConfirm={confirm} onCancel={cancel} />
        </>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    const grouped = result.bindings.map((binding) => {
      const mount = sites.get(binding.mountSiteIds[0] ?? '');
      const site = sites.get(binding.siteId);
      return [
        mount?.locator.at(-1),
        site?.kind === 'interaction' && site.event,
        binding.branches[0]?.resolution.kind,
        binding.branches[0]?.resolution.kind === 'resolved'
          ? binding.branches[0].resolution.targetIds[0]
          : undefined,
      ];
    });
    expect(grouped).toEqual(
      expect.arrayContaining([
        [
          'id=positive',
          'click',
          'resolved',
          'action:src/app/actions.ts#confirm',
        ],
        [
          'id=negative',
          'click',
          'resolved',
          'action:src/app/actions.ts#confirm',
        ],
        [
          'id=critical',
          'submit',
          'resolved',
          'action:src/app/actions.ts#confirm',
        ],
        ['id=critical', 'click', 'optional-absent', undefined],
      ]),
    );
    expect(grouped.filter((row) => row[1] === 'submit')).toHaveLength(1);
    expect(
      grouped.filter((row) => row[3] === 'action:src/app/actions.ts#cancel'),
    ).toHaveLength(3);
  });

  it.each([
    [
      '書き換え',
      'const { onConfirm: approved } = props; props.onConfirm = unknown;',
    ],
    ['再代入', 'const { onConfirm: approved } = props; approved = unknown;'],
    ['escape', 'const { onConfirm: approved } = props; consume(props);'],
    [
      'shorthand escape',
      'const { onConfirm: approved } = props; consume({props});',
    ],
    [
      'optional receiver',
      'const { onConfirm: approved } = props; props.mutate?.();',
    ],
    [
      'wrapped receiver',
      'const { onConfirm: approved } = props; (props.mutate!)();',
    ],
    [
      'receiverを伴う未知の呼び出し',
      'const { onConfirm: approved } = props; props.mutate();',
    ],
    ['computed', 'const { ["onConfirm"]: approved } = props;'],
    ['nested', 'const { section: { onConfirm: approved } } = props;'],
    ['rest', 'const { onConfirm: approved, ...rest } = props;'],
    ['重複', 'const { onConfirm: approved, onConfirm: duplicate } = props;'],
    [
      '複数分割',
      'const { onConfirm: approved } = props; const { unused } = props;',
    ],
    ['非literal default', 'const { onConfirm: approved = unknown } = props;'],
    ['別object', 'const { onConfirm: approved } = other;'],
  ])('%sを供給済みcallbackとみなさない', (_name, setup) => {
    const result = inspect(`
      declare const unknown: unknown;
      declare const other: { onConfirm: typeof confirm };
      declare function consume(value: unknown): void;
      const Dialog = (props) => {
        ${setup}
        return <button onClick={approved}/>;
      };
      export default function Page() { return <Dialog onConfirm={confirm}/>; }
    `);
    expect(
      result.bindings
        .flatMap(({ branches }) => branches)
        .map(({ resolution }) => resolution.kind),
    ).toEqual(['unresolved']);
  });

  it('シャドーされた同名のpropsや分岐変数を外側の供給値に置き換えない', () => {
    const result = inspect(`
      declare const opaque: unknown;
      const Dialog = (props) => {
        const direct = props.onConfirm;
        const { tone } = props;
        const critical = tone === 'critical';
        const nested = (props) => {
          const { tone } = props;
          const critical = opaque;
          if (critical) cancel();
        };
        return <section>
          <button id="direct" onClick={direct}/>
          <button id="nested" onClick={() => nested({ tone: 'negative' })}/>
          {critical && <form onSubmit={cancel}/>}
        </section>;
      };
      export default function Page() {
        return <Dialog tone="negative" onConfirm={confirm}/>;
      }
    `);
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    expect(
      result.bindings.map(
        ({ siteId }) =>
          sites.get(siteId)?.kind === 'interaction' &&
          sites.get(siteId)?.locator.at(-1),
      ),
    ).toEqual(['id=direct', 'id=nested']);
    expect(
      result.bindings.flatMap(({ branches }) =>
        branches.flatMap(({ resolution }) =>
          'targetIds' in resolution ? resolution.targetIds : [],
        ),
      ),
    ).toEqual(
      expect.arrayContaining([
        'action:src/app/actions.ts#confirm',
        'action:src/app/actions.ts#cancel',
      ]),
    );
  });

  it('unknown JSX spreadや型だけのtoneは判定しない', () => {
    const result = inspect(`
      declare const unknown: object;
      declare const cast: 'critical';
      const Dialog = (props) => {
        const { tone, onConfirm: approved } = props;
        const critical = tone === 'critical';
        return critical ? <form onSubmit={approved}/> : <button onClick={approved}/>;
      };
      export default function Page() {
        return <>
          <Dialog id="spread" tone="positive" onConfirm={confirm} {...unknown}/>
          <Dialog id="cast" tone={cast} onConfirm={confirm}/>
        </>;
      }
    `);
    expect(result.bindings).toHaveLength(4);
    expect(result.diagnostics.map(({ code }) => code)).toContain(
      'SURFACE_CALLBACK_UNKNOWN',
    );
  });
  it('値を書かない属性はtrueとして分岐を選び、使われない側の操作を作らない', () => {
    const result = inspect(`
      const Frame = ({ below = false, aside }) => {
        const panel = <aside>{aside}</aside>;
        return <article>
          {below ? null : panel}
          <p>本文</p>
          {below ? panel : null}
        </article>;
      };
      export default function Page() {
        return <Frame below aside={<button id="save" onClick={confirm}>保存</button>} />;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    // 本文の上と下の2経路のうち、below=trueで描かれる下の経路だけが残る。
    const sites = new Map(result.sites.map((site) => [site.id, site]));
    expect(
      result.bindings.map(({ mountSiteIds }) =>
        mountSiteIds.flatMap(
          (id) =>
            sites.get(id)?.locator.filter((part) => part.startsWith('when:')) ??
            [],
        ),
      ),
    ).toEqual([['when:true']]);
  });
});
