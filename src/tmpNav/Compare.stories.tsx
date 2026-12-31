import type { Meta, StoryObj } from '@storybook/react';

type Cell = {
  id: string;
  caption: string;
  width: number;
  height: number;
  action?: 'collapse' | 'menu';
};
type CompareProps = { columns: number; scale: number; cells: Cell[] };

const Compare = ({ columns, scale, cells }: CompareProps) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: `repeat(${columns}, max-content)`,
      gap: 24,
      padding: 24,
      background: '#78828a',
      width: 'max-content',
      minHeight: '100vh',
      boxSizing: 'border-box',
      alignContent: 'start',
    }}
  >
    {cells.map((cell) => (
      <div key={`${cell.id}-${cell.width}-${cell.action ?? ''}`}>
        <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>
          {cell.caption}
        </div>
        <div
          data-measure
          style={{
            color: '#fff',
            fontSize: 14,
            marginBottom: 6,
            minHeight: 21,
          }}
        />
        <div
          style={{
            width: cell.width * scale,
            height: cell.height * scale,
            overflow: 'hidden',
          }}
        >
          <iframe
            title={cell.caption}
            data-action={cell.action}
            src={`iframe.html?id=tmp-frames--${cell.id}&viewMode=story`}
            style={{
              width: cell.width,
              height: cell.height,
              border: 0,
              display: 'block',
              transform: `scale(${scale})`,
              transformOrigin: '0 0',
            }}
          />
        </div>
      </div>
    ))}
  </div>
);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const NAV = 'nav[aria-label="モバイルナビゲーション"]';

const run = async (canvasElement: HTMLElement) => {
  const frames = [...canvasElement.querySelectorAll('iframe')];
  await Promise.all(
    frames.map(async (frame) => {
      for (let i = 0; i < 250; i += 1) {
        if (frame.contentDocument?.querySelector(NAV)) break;
        await wait(100);
      }
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) return;
      await doc.fonts.ready;
      await wait(300);
      if (frame.dataset.action === 'collapse')
        win.scrollTo({ top: 200, behavior: 'instant' });
      if (frame.dataset.action === 'menu')
        doc
          .querySelector<HTMLElement>('[aria-controls="mobile-quick-actions"]')
          ?.click();
      await wait(900);
      const nav = doc.querySelector(NAV)?.getBoundingClientRect();
      const fab = doc
        .querySelector('[aria-controls="mobile-quick-actions"]')
        ?.getBoundingClientRect();
      const label = frame.parentElement?.previousElementSibling;
      if (!nav || !fab || !label) return;
      const px = (n: number) => Math.round(n * 10) / 10;
      const tabs = [...doc.querySelectorAll(`${NAV} a`)]
        .map((a) => px(a.getBoundingClientRect().width))
        .join(' / ');
      label.textContent = `左 ${px(nav.left)}・右 ${px(frame.clientWidth - fab.right)}・高さ バー ${px(nav.height)} 丸 ${px(fab.height)}・タブ ${tabs}`;
    }),
  );
};

const meta = {
  title: 'Pages/0下のナビ/見比べ',
  component: Compare,
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        narrow: { name: 'n', styles: { width: '2147px', height: '900px' } },
        wide: { name: 'w', styles: { width: '1220px', height: '900px' } },
        states: { name: 's', styles: { width: '1665px', height: '900px' } },
      },
    },
  },
  play: async ({ canvasElement }) => run(canvasElement),
} satisfies Meta<typeof Compare>;
export default meta;
type Story = StoryObj<typeof meta>;

const TABS = [
  ['home', 'ホーム'],
  ['scenario', 'シナリオ'],
  ['session', 'セッション'],
  ['recruit', '募集'],
] as const;

const grid = (name: string, widths: number[]): Story => ({
  globals: { viewport: { value: name, isRotated: false } },
  args: {
    columns: widths.length,
    scale: 1.5,
    cells: TABS.flatMap(([id, label]) =>
      widths.map((width) => ({
        id: `new-${id}`,
        caption: `${width}px ${label}`,
        width,
        height: 110,
      })),
    ),
  },
});

export const Narrow = grid('narrow', [320, 335, 336, 360]);
export const Wide = grid('wide', [375, 390]);

export const States: Story = {
  globals: { viewport: { value: 'states', isRotated: false } },
  args: {
    columns: 3,
    scale: 1.5,
    cells: [
      ...[320, 336, 390].map((width) => ({
        id: 'new-session',
        caption: `${width}px 縮んだ形`,
        width,
        height: 110,
        action: 'collapse' as const,
      })),
      ...[320, 336, 390].map((width) => ({
        id: 'new-session',
        caption: `${width}px クイック操作`,
        width,
        height: 440,
        action: 'menu' as const,
      })),
    ],
  },
};
