// キャンバスの実行環境の代わりに、ボード（*.dc.html）を手元のブラウザで描く最小の実装。
// ボードは先頭で ./support.js を読み込むので、render.mjs がこのファイルをその名前で返す。
// 対応する書式: {{ 参照 }}（ドット区切りとリテラルだけ）、<helmet>、<sc-if value>、<sc-for list as>、
// on〜="{{ 関数 }}" のイベント、class Component extends DCLogic（props / state / setState / renderVals）。
// 対応しない書式（ボードで使っていないもの）: <dc-import>。見つけたらエラーを出す。
(() => {
  const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  const WHOLE_HOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  // 値を属性ではなくプロパティに入れる名前（React と同じ扱い）
  const PROPERTY_NAMES = new Set(['value', 'checked', 'disabled', 'selected']);

  class DCLogic {
    constructor(props) {
      this.props = props;
      this.state = {};
    }
    setState(partial) {
      const next =
        typeof partial === 'function'
          ? partial(this.state, this.props)
          : partial;
      this.state = { ...this.state, ...next };
      this.__schedule?.();
    }
    forceUpdate() {
      this.__schedule?.();
    }
  }
  window.DCLogic = DCLogic;

  const lookup = (expr, scopes) => {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    const quoted = expr.match(/^(['"])(.*)\1$/);
    if (quoted) return quoted[2];
    const [head, ...rest] = expr.split('.');
    const scope = scopes.find((s) => s != null && head in s);
    if (!scope) return undefined;
    return rest.reduce(
      (v, key) => (v == null ? undefined : v[key]),
      scope[head],
    );
  };

  const interpolate = (text, scopes) =>
    text.replace(HOLE, (_, expr) => {
      const v = lookup(expr, scopes);
      return v == null ? '' : String(v);
    });

  const setAttribute = (el, name, raw, scopes) => {
    const whole = raw.match(WHOLE_HOLE);
    if (name.startsWith('on')) {
      if (!whole)
        throw new Error(`イベントは {{ 関数 }} だけで書く: ${name}="${raw}"`);
      const fn = lookup(whole[1], scopes);
      if (typeof fn === 'function') el.addEventListener(name.slice(2), fn);
      return;
    }
    if (!whole) {
      el.setAttribute(name, interpolate(raw, scopes));
      return;
    }
    const v = lookup(whole[1], scopes);
    if (PROPERTY_NAMES.has(name) && !(el instanceof SVGElement)) {
      el[name] = name === 'value' ? (v ?? '') : Boolean(v);
      if (name === 'value' && v != null) el.setAttribute('value', String(v));
      else if (v === true) el.setAttribute(name, '');
      return;
    }
    // aria-* と data-* は真偽値も文字で出す（React と同じ）
    if (name.startsWith('aria-') || name.startsWith('data-')) {
      if (v != null) el.setAttribute(name, String(v));
      return;
    }
    if (v == null || v === false) return;
    el.setAttribute(name, v === true ? '' : String(v));
  };

  const renderNodes = (nodes, scopes, out) => {
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        out.appendChild(
          document.createTextNode(interpolate(node.data, scopes)),
        );
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = node.localName;
      if (tag === 'helmet') continue;
      if (tag === 'dc-import')
        throw new Error('<dc-import> には対応していない');
      if (tag === 'sc-if') {
        const m = (node.getAttribute('value') ?? '').match(WHOLE_HOLE);
        if (m && lookup(m[1], scopes))
          renderNodes(node.childNodes, scopes, out);
        continue;
      }
      if (tag === 'sc-for') {
        const m = (node.getAttribute('list') ?? '').match(WHOLE_HOLE);
        const list = m ? lookup(m[1], scopes) : [];
        const as = node.getAttribute('as') ?? 'item';
        (Array.isArray(list) ? list : []).forEach((item, index) => {
          renderNodes(
            node.childNodes,
            [{ [as]: item, $index: index }, ...scopes],
            out,
          );
        });
        continue;
      }
      // tagName は HTML の要素だと大文字（INPUT）になり、別の要素ができてしまうので localName で作る
      const el = document.createElementNS(node.namespaceURI, node.localName);
      for (const attr of node.attributes) {
        if (attr.name.startsWith('hint-')) continue;
        setAttribute(el, attr.name, attr.value, scopes);
      }
      // <template> の中身は content に入るので、両方をたどる
      renderNodes(
        node.localName === 'template'
          ? node.content.childNodes
          : node.childNodes,
        scopes,
        el,
      );
      out.appendChild(el);
    }
  };

  // 組み直したあとも入力中の欄のフォーカスとカーソル位置を保つ
  const pathOf = (root, el) => {
    const path = [];
    for (let n = el; n && n !== root; n = n.parentNode) {
      path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
    }
    return path;
  };
  const nodeAt = (root, path) => path.reduce((n, i) => n?.childNodes[i], root);

  const mount = () => {
    const host = document.querySelector('x-dc');
    const script = document.querySelector('script[data-dc-script]');
    if (!host) throw new Error('<x-dc> が無い');
    const template = Array.from(host.childNodes);
    const helmet = host.querySelector(':scope > helmet');
    if (helmet)
      for (const child of Array.from(helmet.children))
        document.head.appendChild(child);
    host.remove();

    const declared = JSON.parse(script?.getAttribute('data-props') || '{}');
    const props = {};
    for (const [key, spec] of Object.entries(declared)) {
      if (spec && typeof spec === 'object' && 'default' in spec)
        props[key] = spec.default;
    }
    const code =
      script?.textContent ??
      'class Component extends DCLogic { renderVals() { return {}; } }';
    const Component = new Function('DCLogic', `${code}\n;return Component;`)(
      DCLogic,
    );
    const instance = new Component(props);
    instance.props = props;
    instance.state ??= {};

    const root = document.createElement('div');
    root.setAttribute('data-dc-root', '');
    document.body.appendChild(root);

    let scheduled = false;
    const render = () => {
      scheduled = false;
      const active = document.activeElement;
      const focus =
        active && root.contains(active)
          ? {
              path: pathOf(root, active),
              start: active.selectionStart,
              end: active.selectionEnd,
            }
          : null;
      const frag = document.createDocumentFragment();
      renderNodes(template, [instance.renderVals() ?? {}], frag);
      root.replaceChildren(frag);
      if (focus) {
        const el = nodeAt(root, focus.path);
        el?.focus?.();
        if (el && focus.start != null)
          el.setSelectionRange?.(focus.start, focus.end);
      }
    };
    instance.__schedule = () => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(render);
    };
    render();
    instance.componentDidMount?.();
    document.documentElement.setAttribute('data-dc-ready', '');
  };

  const start = () => {
    try {
      mount();
    } catch (error) {
      document.documentElement.setAttribute(
        'data-dc-error',
        String(error?.message ?? error),
      );
      throw error;
    }
  };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start);
  else start();
})();
