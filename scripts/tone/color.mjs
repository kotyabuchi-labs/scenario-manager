// HEX と OKLCH を相互に変換する（モックの HEX とトークンの OKLCH を照らし合わせるため）。
//
// 使い方:
//   node scripts/tone/color.mjs '#26593b'          → oklch(0.42 0.0748 155.4)
//   node scripts/tone/color.mjs 0.42 0.075 155     → #26593b
// 計算は Björn Ottosson の OKLab の定義（https://bottosson.github.io/posts/oklab/）に従う。

const toLinear = (v) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toGamma = (v) =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

const hexToOklch = (hex) => {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) =>
    toLinear(Number.parseInt(h.slice(i, i + 2), 16) / 255),
  );
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return `oklch(${+L.toFixed(3)} ${+C.toFixed(4)} ${+H.toFixed(1)})`;
};

const oklchToHex = (L, C, H) => {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  // sRGB の外に出る色は端に寄せる
  return `#${rgb
    .map((v) =>
      Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

const args = process.argv.slice(2);
if (args.length === 1 && /^#?[0-9a-f]{6}$/i.test(args[0])) {
  console.log(hexToOklch(args[0]));
} else if (args.length === 3 && args.every((a) => Number.isFinite(Number(a)))) {
  console.log(oklchToHex(...args.map(Number)));
} else {
  console.error("使い方: node scripts/tone/color.mjs '#rrggbb' | <L> <C> <H>");
  process.exit(1);
}
