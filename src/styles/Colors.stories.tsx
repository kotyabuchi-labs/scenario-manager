import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import { semanticTokens } from './semanticTokens';
import { colorValues } from './tokens/colorValues';

import { TonePicker } from '@/components/blocks/TonePicker';
import {
  getServerTone,
  getTone,
  subscribeTone,
} from '@/components/blocks/TonePicker/toneStore';

import type { Meta, StoryObj } from '@storybook/react';

/**
 * 色のトークン一覧
 *
 * トークンの定義（base は `tokens/colorValues.ts`、semantic は `semanticTokens.ts`）から `colors.*` をすべて拾い、
 * 基本の色（base）と役割の色（semantic）に分けて並べる。トークンを足す・消すと自動で反映される。
 *
 * - 見本は CSS 変数で塗るので、配色を切り替えると今の画面と同じ色になる
 * - 「参照先」は semantic トークンの定義（`semanticTokens.ts`）の値
 * - 「実際の値」はブラウザが計算した色
 */
const meta = {
  title: 'Tokens/Colors',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

type TokenEntry = {
  name: string;
  variable: string;
  reference: string | undefined;
};

// PandaCSS の CSS 変数名の規則（ドット → ハイフン、キャメル → ケバブ）でトークン名から変数名を作る
const toVariable = (name: string) =>
  `var(--${name
    .replace(/\./g, '-')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()})`;

// semantic トークンの定義を `colors.bg.page` → `{colors.mist.150}` の形に平らにする
const flattenReferences = (
  node: unknown,
  path: string[],
  out: Map<string, string>,
) => {
  if (typeof node !== 'object' || node === null) return;
  if ('value' in node) {
    const { value } = node as { value: unknown };
    out.set(
      path.join('.'),
      typeof value === 'string' ? value : JSON.stringify(value),
    );
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    flattenReferences(child, [...path, key], out);
  }
};

const semanticReferences = new Map<string, string>();
flattenReferences(semanticTokens.colors, ['colors'], semanticReferences);

const baseNames: string[] = [];
const collectBase = (node: unknown, path: string[]) => {
  if (typeof node !== 'object' || node === null) return;
  if ('value' in node) {
    baseNames.push(path.join('.'));
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    collectBase(child, [...path, key]);
  }
};
collectBase(colorValues, ['colors']);

const toEntries = (names: string[], withReference: boolean): TokenEntry[] =>
  names.map((name) => ({
    name,
    variable: toVariable(name),
    reference: withReference ? semanticReferences.get(name) : undefined,
  }));

const baseEntries = toEntries(baseNames, false);
const semanticEntries = toEntries([...semanticReferences.keys()], true);

// `colors.<グループ>.…` の2段目でまとめる
const groupBy = (entries: TokenEntry[]) => {
  const groups = new Map<string, TokenEntry[]>();
  for (const entry of entries) {
    const group = entry.name.split('.')[1] ?? '';
    groups.set(group, [...(groups.get(group) ?? []), entry]);
  }
  return [...groups.entries()];
};

// 透明度を見せるためのチェッカー背景
const checker =
  'repeating-conic-gradient(#d4d4d4 0% 25%, #fff 0% 50%) 0 / 12px 12px';

const mono = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const Row = ({ entry, tone }: { entry: TokenEntry; tone: string }) => {
  const swatchRef = useRef<HTMLDivElement>(null);
  const [computed, setComputed] = useState('');

  // 配色を切り替えたら計算し直す（tone を依存に入れて再計算させる）
  // biome-ignore lint/correctness/useExhaustiveDependencies: tone は変数の値が変わった合図として使う
  useLayoutEffect(() => {
    const el = swatchRef.current;
    if (el) setComputed(getComputedStyle(el).backgroundColor);
  }, [tone]);

  return (
    <tr>
      <td style={{ padding: '6px 12px', fontFamily: mono, fontSize: 12 }}>
        {entry.name.replace(/^colors\./, '')}
      </td>
      <td style={{ padding: '6px 12px' }}>
        <div
          style={{
            width: 96,
            height: 28,
            borderRadius: 6,
            background: checker,
            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.12)',
          }}
        >
          <div
            ref={swatchRef}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 6,
              background: entry.variable,
            }}
          />
        </div>
      </td>
      <td
        style={{
          padding: '6px 12px',
          fontFamily: mono,
          fontSize: 11,
          color: '#555',
        }}
      >
        {entry.reference ?? '—'}
      </td>
      <td
        style={{
          padding: '6px 12px',
          fontFamily: mono,
          fontSize: 11,
          color: '#555',
        }}
      >
        {computed}
      </td>
    </tr>
  );
};

const Section = ({
  title,
  entries,
  tone,
  withReference,
}: {
  title: string;
  entries: TokenEntry[];
  tone: string;
  withReference: boolean;
}) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <h2 style={{ margin: 0, fontSize: 18 }}>
      {title}（{entries.length}）
    </h2>
    {groupBy(entries).map(([group, items]) => (
      <table
        key={group}
        style={{
          borderCollapse: 'collapse',
          background: '#fff',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <caption
          style={{
            textAlign: 'left',
            fontWeight: 700,
            fontSize: 14,
            padding: '8px 0',
          }}
        >
          {group}
        </caption>
        <thead>
          <tr style={{ fontSize: 11, color: '#777', textAlign: 'left' }}>
            <th style={{ padding: '6px 12px', width: 280 }}>トークン</th>
            <th style={{ padding: '6px 12px', width: 120 }}>見本</th>
            <th style={{ padding: '6px 12px', width: 280 }}>
              {withReference ? '参照先' : ''}
            </th>
            <th style={{ padding: '6px 12px' }}>実際の値</th>
          </tr>
        </thead>
        <tbody>
          {items.map((entry) => (
            <Row key={entry.name} entry={entry} tone={tone} />
          ))}
        </tbody>
      </table>
    ))}
  </section>
);

const ColorTokens = () => {
  const tone = useSyncExternalStore(subscribeTone, getTone, getServerTone);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 32,
        padding: 24,
        background: '#f4f4f4',
        color: '#222',
        minHeight: '100vh',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <TonePicker labelId="colors-tone-label" />
        <span id="colors-tone-label" style={{ fontSize: 12, color: '#666' }}>
          配色を切り替えると見本と実際の値が変わる
        </span>
      </div>
      <Section
        title="役割の色（semantic）"
        entries={semanticEntries}
        tone={tone}
        withReference
      />
      <Section
        title="基本の色（base）"
        entries={baseEntries}
        tone={tone}
        withReference={false}
      />
    </div>
  );
};

/**
 * 全カラートークン（base と semantic）
 */
export const All: Story = {
  name: '一覧',
  render: () => <ColorTokens />,
};
