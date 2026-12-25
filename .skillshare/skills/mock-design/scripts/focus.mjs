// フォーカスの枠の決まり（references/tone.md の「動き」）に反する行を探す。gen.mjs と audit.mjs が使う。
// 枠はキーボードで操作しているときだけ出すので、:focus・:focus-within と、描き込んだ輪郭を違反とする。
// 明確な理由があるものは、同じ行に `focus-ok: 理由` と書く。
const CLICK_FOCUS = /:focus(?!-visible)(?![\w])/;
// 選択中を示す枠（offset 3px など）と区別するため、フォーカスの輪郭と同じ形だけを見る
const DRAWN_RING = /outline:\s*2px solid [^;"'}]+;\s*outline-offset:\s*2px/;
const RING_RULE = /:focus-visible[^{}]*\{[^}]*\}/g;

export const findFocusViolations = (source) =>
  source.split('\n').flatMap((text, i) => {
    if (text.includes('focus-ok:')) return [];
    const found = [];
    if (CLICK_FOCUS.test(text)) {
      found.push(':focus / :focus-within（:focus-visible にする）');
    }
    if (DRAWN_RING.test(text.replace(RING_RULE, ''))) {
      found.push('フォーカス中の輪郭の描き込み（消す）');
    }
    return found.map((reason) => ({ line: i + 1, reason }));
  });
