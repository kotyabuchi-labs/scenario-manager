// 画面の説明文（references/tone.md の「文言」に反する文）を探す。gen.mjs と audit.mjs が使う。
// 見る文は「です・ます」「ください」などで終わる文。次は、見た目に置き換えられないので違反にしない。
//   - 起きたことを知らせる文（「〜しました」「〜できませんでした」）と、0件を知らせる文（「〜ありません」）
//   - 見出し（h1〜h6）と、確認のダイアログ（role="alertdialog"）の本文
//   - エラーと結果（role="alert" / "status"）の最初の1文と、そのあとの「〜ください」
//   - 入力済みの文（textarea・input の値）、「例:」で始まる案内文字、簡易通知の行（.nrow）
// それ以外で残す文は、見た目に置き換えられない理由を書く（書き方は COPY_RULE）。
export const COPY_RULE = [
  '画面で説明文を読ませない。まず見た目（札・アイコン・件数・選択肢の形・入力に合わせて変わる見本）で伝えられないかを考え、文を消す（置き換えの型は references/ui-over-text.md）。',
  '見本の投稿や規約の本文など、見た目に置き換えられない文だけを、理由を書いて残す。',
  '  要素: <p data-copy-ok="理由">…</p>（中の要素と、中の {{項目}} に入る文字列にも効く）',
  '  スクリプト: 同じ行に // copy-ok: 理由',
].join('\n');

const SENTENCE =
  /(?:です|ます|ませんか?|ください|ましょう)[。！？!?]?(?:（[^）]*）)?$/;
const EXAMPLE = /^例[:：]/;
const EVENT = /(?:ました|でした)[。！]?$/;
const NONE = /(?:あり|い)ません。?$/;
const REQUEST = /ください。?$/;

const TAG = /<(\/?)([\w-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
const VOID = new Set(['br', 'hr', 'img', 'input', 'link', 'meta']);
const BINDING = /\{\{\s*(?:[\w$]+\.)*([\w$]+)\s*\}\}/g;
const SCRIPT_TOKEN = /\/\/[^\n]*|(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
const NEAREST_KEY = /([\w$]+)\s*(?::|=(?![=>]))/;

const attr = (attrs, name) =>
  attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const blank = (text) => text.replace(/[^\n]/g, ' ');
const lineAt = (source, index) => source.slice(0, index).split('\n').length;
const bindings = (text) => [...text.matchAll(BINDING)].map((m) => m[1]);

/** 文字列の中の、説明文にあたる文を返す */
const explanations = (text, { isNotice = false } = {}) => {
  if (EXAMPLE.test(text.trim())) return [];
  return text
    .split(/(?<=[。！？!?])/)
    .map((s) => s.trim())
    .filter(
      (s, i) =>
        SENTENCE.test(s) &&
        !EVENT.test(s) &&
        !NONE.test(s) &&
        !(isNotice && (i === 0 || REQUEST.test(s))),
    );
};

/** 要素が、中の文をどう扱うかを決める。'ok' は見ない、'notice' はエラーと結果の文として見る */
const scopeOf = (tag, attrs) => {
  const role = attr(attrs, 'role');
  if (attr(attrs, 'data-copy-ok')?.trim()) return 'ok';
  if (/^h[1-6]$/.test(tag) || tag === 'textarea') return 'ok';
  if (role === 'alertdialog') return 'ok';
  if (/(?:^|\s)nrow(?:\s|$)/.test(attr(attrs, 'class') ?? '')) return 'ok';
  if (role === 'alert' || role === 'status') return 'notice';
  return undefined;
};

/** 部品（*.part.html）とボード（*.dc.html）から、画面の HTML とスクリプトを同じ位置のまま取り出す */
const split = (source) => {
  const script =
    source.match(/\n@@SCRIPT\n([\s\S]*)$/) ??
    source.match(/<script[^>]*data-dc-script[^>]*>([\s\S]*?)<\/script>/);
  const scriptStart = script
    ? script.index + script[0].indexOf(script[1])
    : source.length;
  const scriptEnd = scriptStart + (script?.[1].length ?? 0);
  const html = source
    .slice(0, scriptStart)
    .replace(/^@@META[^\n]*/, blank)
    .replace(/\n@@CSS\n[\s\S]*?(?=\n@@BODY\n)/, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(style|title|script|svg)\b[\s\S]*?<\/\1>/g, blank);
  return { html, script: source.slice(scriptStart, scriptEnd), scriptStart };
};

export const findCopyViolations = (source) => {
  const { html, script, scriptStart } = split(source);
  const found = [];
  const report = (index, texts) => {
    for (const text of texts) found.push({ line: lineAt(source, index), text });
  };

  // {{項目}} がどの扱いの要素に入るか。1か所でもふつうの要素に入れば、その文字列を調べる
  const keyScopes = new Map();
  const bind = (keys, scope) => {
    for (const key of keys)
      keyScopes.set(key, new Set([...(keyScopes.get(key) ?? []), scope]));
  };

  const open = [];
  for (const m of html.matchAll(TAG)) {
    const [, closing, tag, attrs, text] = m;
    const scopes = open.map((e) => e.scope);
    const scope = scopes.includes('ok') ? 'ok' : scopes.findLast(Boolean);
    if (text !== undefined) {
      bind(bindings(text), scope);
      if (scope !== 'ok')
        report(
          m.index + text.search(/\S|$/),
          explanations(text, { isNotice: scope === 'notice' }),
        );
      continue;
    }
    if (closing) {
      const i = open.map((e) => e.tag).lastIndexOf(tag);
      if (i !== -1) open.length = i;
      continue;
    }
    const own = scopeOf(tag, attrs);
    if (scope !== 'ok' && own !== 'ok')
      report(m.index, explanations(attr(attrs, 'placeholder') ?? ''));
    if (tag === 'input') bind(bindings(attr(attrs, 'value') ?? ''), 'ok');
    if (!VOID.has(tag) && !attrs.endsWith('/')) open.push({ tag, scope: own });
  }

  const masked = script.replace(SCRIPT_TOKEN, blank);
  const lines = script.split('\n');
  for (const m of script.matchAll(SCRIPT_TOKEN)) {
    if (m[2] === undefined) continue;
    const line = lines[lineAt(script, m.index) - 1];
    if (/\/\/.*copy-ok:\s*\S/.test(line)) continue;
    const statement = masked
      .slice(0, m.index)
      .split(/[;,{}[\]]/)
      .at(-1);
    const scopes = keyScopes.get(statement.match(NEAREST_KEY)?.[1]);
    const isBoundOnlyTo = (...allowed) =>
      scopes !== undefined && [...scopes].every((s) => allowed.includes(s));
    if (isBoundOnlyTo('ok')) continue;
    report(
      scriptStart + m.index,
      explanations(m[2], { isNotice: isBoundOnlyTo('ok', 'notice') }),
    );
  }
  return found;
};
