#!/usr/bin/env python3
"""README の図（SVG）を書き出す。

使い方（リポジトリのルートで）:

    python3 docs/readme/build_images.py

docs/readme/images/ に、図ごとに「幅3段階 × ライト・ダーク」の6枚と、
版を消すための hide.svg を書き出す。README.md に貼るマークアップは
`--markup` を付けると標準出力に出る。標準ライブラリだけで動く。

図の文言を変えるときは、このファイルの CONTENT を直して書き出し直す。
"""

from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from html import escape
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent / "images"
IMAGE_PATH = "docs/readme/images"

FONT = (
    "'Noto Sans JP','Noto Sans CJK JP','Hiragino Sans','Hiragino Kaku Gothic ProN',"
    "'Yu Gothic UI','Meiryo',-apple-system,'Segoe UI',sans-serif"
)
MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace"

# ---------------------------------------------------------------------------
# 色（アプリの主色 accent = oklch(0.42 0.075 155) と状態の色から取った値）
# ---------------------------------------------------------------------------

THEMES = {
    "light": {
        "text": "#16261B",
        "sub": "#5B675E",
        "line": "#D3DDD6",
        "card": "#F6F9F7",
        "accent": "#26593B",
        "accent_soft": "#E0EEE4",
        "mascot": "#16261B",
        "eye": "#F4405C",
        "tints": {
            "green": ("#26593B", "#E0EEE4"),
            "pink": ("#7C2B50", "#F4DEE5"),
            "blue": ("#325167", "#DBE6EE"),
            "sand": ("#634814", "#EFE3CF"),
        },
    },
    "dark": {
        "text": "#E6EDF3",
        "sub": "#9DA9A1",
        "line": "#2E3A33",
        "card": "#121A15",
        "accent": "#88C99E",
        "accent_soft": "#1A2B21",
        "mascot": "#E6EDF3",
        "eye": "#F4405C",
        "tints": {
            "green": ("#88C99E", "#1A2B21"),
            "pink": ("#E8A6C1", "#2A1820"),
            "blue": ("#9DC0DA", "#16212B"),
            "sand": ("#D9B97E", "#2A2214"),
        },
    },
}

# ---------------------------------------------------------------------------
# 幅の段階。GitHub の本文欄の幅は画面幅どおりに変わらない（768px 以上で右に欄が出る）ため、
# 本文欄の幅で区切った3段階を、画面幅の条件に直して切り替える。
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Variant:
    name: str  # ファイル名の印（wide は印なし）
    width: int
    hide_media: str  # この版を使わない画面幅
    full_width: bool  # 本文欄いっぱいに広げるか


VARIANTS = [
    Variant(
        "narrow",
        380,
        "(min-width: 668px) and (max-width: 767px), (min-width: 932px)",
        True,
    ),
    Variant(
        "mid",
        620,
        "(max-width: 667px), (min-width: 768px) and (max-width: 931px), (min-width: 1266px)",
        True,
    ),
    Variant("wide", 838, "(max-width: 1265px)", False),
]

# ---------------------------------------------------------------------------
# 文言（README とアプリの about / ランディングの説明に合わせる）
# ---------------------------------------------------------------------------

CONTENT = {
    "title": "シナプレ管理くん",
    "tagline": "TRPGセッションをもっと快適に。",
    "lead": "シナリオ探しから|日程調整、|遊んだ記録まで。",
    "chips": ["シナリオ検索", "セッション募集", "日程調整", "プレイ記録", "Discord連携"],
    "features": [
        {
            "icon": "search",
            "tint": "green",
            "title": "シナリオを探す",
            "text": "システム・人数・時間・|タグで絞り込み、|レビューを読んで選べる",
            "points": [
                "BOOTH・TALTOの配布ページの|URLから登録",
                "お気に入り・プレイ済みで|手元を整理",
            ],
        },
        {
            "icon": "calendar",
            "tint": "pink",
            "title": "セッションを立てる",
            "text": "募集を出して参加申請を受け付け、|全員がそろう日程を決められる",
            "points": [
                "スケジュールを重ねて|おすすめ候補を表示",
                "Discordで提出や開催を|リマインド",
            ],
        },
        {
            "icon": "history",
            "tint": "blue",
            "title": "遊んだ記録を残す",
            "text": "遊んだセッションを履歴にまとめ、|いつでも振り返れる",
            "points": [
                "遊んだセッションと|一緒に遊んだ人を一覧",
                "シナリオにプレイ動画と|レビューを残せる",
            ],
        },
        {
            "icon": "spoiler",
            "tint": "sand",
            "title": "ネタバレから守る",
            "text": "未プレイの人が、|うっかり内容を知らないようにする",
            "points": [
                "ネタバレありの感想は|押すまで隠す",
                "ネタバレを含むプレイ動画も|隠して表示",
            ],
        },
    ],
    "flow": [
        ("募集する", "セッションを|作って募集する"),
        ("参加を決める", "届いた申請を|承認・拒否する"),
        ("予定を集める", "参加者が|予定を出す"),
        ("日程を確定", "全員がそろう|候補から選ぶ"),
        ("記録を残す", "履歴で振り返り、|レビューを書く"),
    ],
}

# ---------------------------------------------------------------------------
# 文字幅の見積もり（閲覧者の端末のフォントで描くので、余裕を持って見積もる）
# ---------------------------------------------------------------------------


def char_width(ch: str) -> float:
    code = ord(ch)
    if ch == " ":
        return 0.32
    if code < 0x80:
        if ch in "il.,:;'|!()[]":
            return 0.34
        if ch.isupper() or ch in "mwMW@%&":
            return 0.75
        return 0.6
    # 端末のフォントや太字で少し広がるので、全角は1文字より広めに見積もる
    return 1.05


def text_width(text: str, size: float) -> float:
    return sum(char_width(c) for c in text) * size


NO_LINE_START = set("、。，．・：；？！ー）」』】ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ")


def plain(value: str) -> str:
    """折り返しの目印 | を除いた文言。"""
    return value.replace("|", "")


def wrap_chars(text: str, size: float, max_width: float) -> list[str]:
    """1文字ずつ折り返す。行頭に句読点や小さい仮名が来ないよう、前の文字ごと送る。"""
    lines: list[str] = []
    current = ""
    for ch in text:
        if text_width(current + ch, size) > max_width and current:
            if ch in NO_LINE_START and len(current) > 1:
                lines.append(current[:-1])
                current = current[-1] + ch
            else:
                lines.append(current)
                current = ch
        else:
            current += ch
    if current:
        lines.append(current)
    return lines


def wrap(text: str, size: float, max_width: float) -> list[str]:
    """文言の | を切れ目の候補として折り返す。1つの切れ目に収まらないときは1文字ずつ折り返す。"""
    lines: list[str] = []
    current = ""
    for segment in text.split("|"):
        if text_width(current + segment, size) <= max_width:
            current += segment
            continue
        if current:
            lines.append(current)
        parts = wrap_chars(segment, size, max_width)
        lines.extend(parts[:-1])
        current = parts[-1]
    if current:
        lines.append(current)
    return lines


# ---------------------------------------------------------------------------
# SVG の部品
# ---------------------------------------------------------------------------


def svg_doc(width: int, height: int, title: str, body: str, style: str = "") -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" font-family="{FONT}">\n'
        f"<title>{escape(title)}</title>\n"
        + (f"<style>{style}</style>\n" if style else "")
        + body
        + "</svg>\n"
    )


def text(
    x: float,
    y: float,
    value: str,
    size: float,
    fill: str,
    weight: int = 400,
    anchor: str = "start",
    family: str | None = None,
) -> str:
    fam = f' font-family="{family}"' if family else ""
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" '
        f'fill="{fill}" text-anchor="{anchor}"{fam}>{escape(value)}</text>\n'
    )


def rect(
    x: float,
    y: float,
    w: float,
    h: float,
    fill: str,
    stroke: str | None = None,
    radius: float = 12,
    dash: bool = False,
) -> str:
    s = f' stroke="{stroke}" stroke-width="1.5"' if stroke else ""
    d = ' stroke-dasharray="6 5"' if dash else ""
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{radius}" '
        f'fill="{fill}"{s}{d}/>\n'
    )


def mascot(x: float, y: float, size: float, t: dict, animate: bool = False) -> str:
    """public/mascot.svg と同じ形。目の穴の後ろに色を敷いて、アプリのアイコンと同じ見た目にする。"""
    scale = size / 1000
    cls = ' class="float"' if animate else ""
    return (
        f'<g transform="translate({x:.1f} {y:.1f}) scale({scale:.4f})">\n'
        f"<g{cls}>\n"
        f'<ellipse cx="500" cy="246" rx="62" ry="86" fill="{t["eye"]}"/>\n'
        f'<ellipse cx="374" cy="412" rx="96" ry="60" fill="{t["eye"]}"/>\n'
        f'<ellipse cx="626" cy="412" rx="96" ry="60" fill="{t["eye"]}"/>\n'
        f'<path fill="{t["mascot"]}" fill-rule="evenodd" d="M110 415 a390 390 0 0 1 780 0 '
        "V894 a78 78 0 0 1 -156 0 V780 a78 78 0 0 0 -156 0 V830 a78 78 0 0 1 -156 0 "
        "V780 a78 78 0 0 0 -156 0 V894 a78 78 0 0 1 -156 0 Z "
        "M443 246 a57 80 0 1 0 114 0 a57 80 0 1 0 -114 0 Z "
        "M284 412 a90 55 0 1 0 180 0 a90 55 0 1 0 -180 0 Z "
        'M536 412 a90 55 0 1 0 180 0 a90 55 0 1 0 -180 0 Z"/>\n'
        "</g>\n</g>\n"
    )


FLOAT_STYLE = (
    "@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-36px)}}"
    ".float{animation:float 4s ease-in-out infinite}"
    "@media (prefers-reduced-motion:reduce){.float{animation:none}}"
)


def icon(kind: str, x: float, y: float, size: float, color: str) -> str:
    """24×24 の線のアイコン（Phosphor の雰囲気に寄せた自作の形）。"""
    s = size / 24
    common = (
        f'fill="none" stroke="{color}" stroke-width="{2 / 1:.1f}" '
        'stroke-linecap="round" stroke-linejoin="round"'
    )
    paths = {
        "search": '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
        "calendar": (
            '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/>'
            '<path d="M3.5 9.5h17M8 3v4M16 3v4"/>'
            '<path d="M8.5 14.5 11 17l4.5-4.5"/>'
        ),
        "history": (
            '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>'
            '<path d="M12 8v4.5l3 2"/>'
        ),
        "spoiler": (
            '<path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z"/>'
            '<circle cx="12" cy="12" r="2.8"/><path d="M4.5 4.5 19.5 19.5"/>'
        ),
    }
    return (
        f'<g transform="translate({x:.1f} {y:.1f}) scale({s:.4f})" {common}>'
        f"{paths[kind]}</g>\n"
    )


def arrow(x1: float, y1: float, x2: float, y2: float, color: str, both: bool = False) -> str:
    """矢印（線と三角）。both で両向き。"""
    angle = math.atan2(y2 - y1, x2 - x1)
    head = 8

    def tip(px: float, py: float, a: float) -> str:
        p1 = (px - head * math.cos(a - 0.45), py - head * math.sin(a - 0.45))
        p2 = (px - head * math.cos(a + 0.45), py - head * math.sin(a + 0.45))
        return (
            f'<path d="M{p1[0]:.1f} {p1[1]:.1f} L{px:.1f} {py:.1f} L{p2[0]:.1f} {p2[1]:.1f}" '
            f'fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" '
            'stroke-linejoin="round"/>\n'
        )

    out = (
        f'<path d="M{x1:.1f} {y1:.1f} L{x2:.1f} {y2:.1f}" stroke="{color}" '
        'stroke-width="2" stroke-linecap="round"/>\n'
    )
    out += tip(x2, y2, angle)
    if both:
        out += tip(x1, y1, angle + math.pi)
    return out


def chip(x: float, y: float, label: str, size: float, t: dict) -> tuple[str, float]:
    w = text_width(label, size) + size * 1.6
    h = size * 2
    body = rect(x, y, w, h, t["accent_soft"], radius=h / 2)
    body += text(x + w / 2, y + h * 0.68, label, size, t["accent"], 600, "middle")
    return body, w


# ---------------------------------------------------------------------------
# 図
# ---------------------------------------------------------------------------


def hero(v: Variant, t: dict) -> str:
    c = CONTENT
    alt = f"{c['title']}　{c['tagline']}{plain(c['lead'])}"
    if v.name == "narrow":
        w, pad = v.width, 4
        body = mascot(pad, 8, 84, t, animate=True)
        body += text(pad + 100, 52, c["title"], 30, t["text"], 700)
        body += text(pad + 100, 82, c["tagline"], 15, t["sub"], 600)
        y = 128
        for line in wrap(c["lead"], 17, w - pad * 2):
            body += text(pad, y, line, 17, t["text"], 500)
            y += 26
        x, y = pad, y - 4
        for label in c["chips"]:
            cw = text_width(label, 15) + 15 * 1.6
            if x + cw > w:
                x, y = pad, y + 40
            part, cw = chip(x, y, label, 15, t)
            body += part
            x += cw + 8
        height = int(y + 30 + 12)
        return svg_doc(w, height, alt, body, FLOAT_STYLE)

    w = v.width
    big = v.name == "wide"
    m_size = 190 if big else 150
    tx = m_size + (40 if big else 28)
    title_size = 44 if big else 36
    body = mascot(8, 12, m_size, t, animate=True)
    body += text(tx, 74 if big else 62, c["title"], title_size, t["text"], 700)
    body += text(tx, 116 if big else 98, c["tagline"], 24 if big else 20, t["accent"], 700)
    body += text(tx, 154 if big else 132, plain(c["lead"]), 18 if big else 16, t["sub"], 500)
    x, y = tx, 178 if big else 150
    size = 15 if big else 14
    for label in c["chips"]:
        cw = text_width(label, size) + size * 1.6
        if x + cw > w:
            x, y = tx, y + size * 2 + 8
        part, cw = chip(x, y, label, size, t)
        body += part
        x += cw + 8
    height = int(max(y + size * 2, 12 + m_size) + 14)
    return svg_doc(w, height, alt, body, FLOAT_STYLE)


def feature_card(x: float, y: float, w: float, f: dict, t: dict, size: float) -> tuple[str, float]:
    fg, bg = t["tints"][f["tint"]]
    pad = 20
    inner = w - pad * 2
    body = ""
    body += rect(x + pad, y + pad, 44, 44, bg, radius=10)
    body += icon(f["icon"], x + pad + 10, y + pad + 10, 24, fg)
    body += text(x + pad + 58, y + pad + 30, f["title"], size + 4, t["text"], 700)
    cy = y + pad + 44 + 30
    for line in wrap(f["text"], size, inner):
        body += text(x + pad, cy, line, size, t["text"])
        cy += size * 1.6
    cy += 4
    for point in f["points"]:
        lines = wrap(point, size - 1, inner - 18)
        body += f'<circle cx="{x + pad + 5:.1f}" cy="{cy - (size - 1) * 0.35:.1f}" r="3" fill="{fg}"/>\n'
        for line in lines:
            body += text(x + pad + 18, cy, line, size - 1, t["sub"])
            cy += (size - 1) * 1.6
    height = cy - y + pad - (size - 1) * 0.6
    return body, height


def features(v: Variant, t: dict) -> str:
    fs = CONTENT["features"]
    alt = "できること。" + " ".join(
        f"{f['title']}：{plain(f['text'])}。{'、'.join(plain(p) for p in f['points'])}。" for f in fs
    )
    size = 15
    gap = 14
    cols = 1 if v.name == "narrow" else 2
    card_w = (v.width - gap * (cols - 1)) / cols
    # 1回目で高さを測り、同じ行のカードの高さをそろえて描く
    heights = [feature_card(0, 0, card_w, f, t, size)[1] for f in fs]
    body = ""
    y = 0.0
    for row in range(math.ceil(len(fs) / cols)):
        items = fs[row * cols : row * cols + cols]
        row_h = max(heights[row * cols : row * cols + cols])
        for i, f in enumerate(items):
            x = i * (card_w + gap)
            body += rect(x + 1, y + 1, card_w - 2, row_h - 2, t["card"], t["line"], 14)
            part, _ = feature_card(x, y, card_w, f, t, size)
            body += part
        y += row_h + gap
    return svg_doc(v.width, int(y - gap + 1), alt, body)


def flow(v: Variant, t: dict) -> str:
    steps = CONTENT["flow"]
    alt = "セッションの流れ。" + "→".join(f"{i + 1} {s[0]}（{plain(s[1])}）" for i, s in enumerate(steps))
    body = ""
    if v.name == "wide":
        n = len(steps)
        gap = 22
        w = (v.width - gap * (n - 1)) / n
        h = 128
        for i, (title, desc) in enumerate(steps):
            x = i * (w + gap)
            body += rect(x + 1, 1, w - 2, h - 2, t["card"], t["line"], 14)
            body += f'<circle cx="{x + 28:.1f}" cy="30" r="14" fill="{t["accent"]}"/>\n'
            body += text(x + 28, 35.5, str(i + 1), 15, t["card"], 700, "middle")
            body += text(x + 16, 72, title, 17, t["text"], 700)
            ty = 98
            for line in wrap(desc, 14, w - 28):
                body += text(x + 16, ty, line, 14, t["sub"])
                ty += 21
            if i < n - 1:
                body += arrow(x + w + 4, h / 2, x + w + gap - 4, h / 2, t["accent"])
        return svg_doc(v.width, h, alt, body)

    # 縦に並べる（番号を線でつなぐ）
    size = 15
    y = 4
    row_h = 66
    for i, (title, desc) in enumerate(steps):
        cy = y + 18
        if i < len(steps) - 1:
            body += (
                f'<path d="M18 {cy + 18:.1f} V{cy + row_h - 18:.1f}" stroke="{t["line"]}" '
                'stroke-width="3" stroke-linecap="round"/>\n'
            )
        body += f'<circle cx="18" cy="{cy:.1f}" r="15" fill="{t["accent"]}"/>\n'
        body += text(18, cy + 5.5, str(i + 1), 15, t["card"], 700, "middle")
        body += text(46, cy + 6, title, size + 2, t["text"], 700)
        body += text(46, cy + 32, plain(desc), size, t["sub"])
        y += row_h
    return svg_doc(v.width, int(y - 8), alt, body)


def node(
    x: float,
    y: float,
    w: float,
    h: float,
    t: dict,
    tag: str,
    title: str,
    lines: list[str],
    code: str | None = None,
    strong: bool = False,
) -> str:
    fill = t["accent_soft"] if strong else t["card"]
    stroke = t["accent"] if strong else t["line"]
    body = rect(x, y, w, h, fill, stroke, 12)
    body += text(x + 16, y + 26, tag, 14, t["accent"] if strong else t["sub"], 600)
    body += text(x + 16, y + 50, title, 18, t["text"], 700)
    ly = y + 74
    for line in lines:
        body += text(x + 16, ly, line, 14, t["sub"])
        ly += 21
    if code:
        body += text(x + 16, ly, code, 14, t["sub"], 400, family=MONO)
    return body


ARCH_ALT = (
    "システム構成。利用者のブラウザは Cloudflare Workers 上の Web アプリ（Next.js 16 を OpenNext で動かす）に"
    "つながる。Web アプリは Supabase（PostgreSQL と Discord ログインの Auth）にデータを読み書きし、"
    "シナリオやフィードバックの画像を Cloudflare R2 に保存する。別の Worker の Discord Bot は、"
    "10分ごとに Supabase を読んで Discord のサーバーと DM に通知を送り、スラッシュコマンドも受け付ける。"
)


def architecture(v: Variant, t: dict) -> str:
    a = t["accent"]
    if v.name == "wide":
        body = ""
        body += node(0, 40, 160, 96, t, "利用者", "ブラウザ", ["PC・スマホ"])
        body += node(0, 232, 160, 96, t, "Discord", "サーバー・DM", ["通知の受け取り"])
        body += rect(196, 8, 404, 336, "none", t["line"], 16, dash=True)
        body += text(214, 32, "Cloudflare Workers", 14, t["sub"], 600)
        body += node(
            214, 46, 368, 124, t, "Web アプリ", "Next.js 16 + OpenNext",
            ["画面・Server Actions・API"], "scenario-manager", strong=True,
        )
        body += node(
            214, 204, 368, 124, t, "Discord Bot", "通知とスラッシュコマンド",
            ["10分ごとの定期実行"], "scenario-manager-discord-bot", strong=True,
        )
        body += node(636, 30, 202, 112, t, "Cloudflare R2", "画像の保存先", ["シナリオ画像", "フィードバックの画像"])
        body += node(636, 172, 202, 156, t, "Supabase", "データと認証", ["PostgreSQL", "Auth（Discordログイン）"])
        body += arrow(160, 88, 212, 88, a)
        body += arrow(582, 80, 634, 80, a)
        body += arrow(582, 140, 634, 200, a)
        body += arrow(582, 270, 634, 270, a)
        body += arrow(162, 280, 212, 280, a, both=True)
        return svg_doc(v.width, 346, ARCH_ALT, body)

    # 縦に積む
    w = v.width
    body = ""
    y = 0.0

    def down(y0: float, x: float, length: float = 34, both: bool = False) -> str:
        return arrow(x, y0 + 4, x, y0 + length - 4, a, both)

    half = (w - 16) / 2
    body += node(0, y, w, 76, t, "利用者", "ブラウザ（PC・スマホ）", [])
    y += 76
    body += down(y, w / 2)
    y += 34
    body += node(0, y, w, 120, t, "Cloudflare Workers ／ Web アプリ", "Next.js 16 + OpenNext",
                 ["画面・Server Actions・API"], "scenario-manager", strong=True)
    y += 120
    body += down(y, half / 2)
    body += down(y, half + 16 + half / 2)
    y += 34
    r2_lines = ["シナリオ画像", "フィードバックの画像"]
    sb_lines = ["PostgreSQL", "Auth（Discord）"]
    body += node(0, y, half, 118, t, "Cloudflare R2", "画像の保存先", r2_lines)
    body += node(half + 16, y, half, 118, t, "Supabase", "データと認証", sb_lines)
    y += 118
    body += arrow(half + 16 + half / 2, y + 30, half + 16 + half / 2, y + 4, a)
    y += 34
    body += node(0, y, w, 120, t, "Cloudflare Workers ／ Discord Bot", "通知とスラッシュコマンド",
                 ["10分ごとの定期実行"], "scenario-manager-discord-bot", strong=True)
    y += 120
    body += down(y, w / 2, both=True)
    y += 34
    body += node(0, y, w, 76, t, "Discord", "サーバー・DM", [])
    y += 76
    return svg_doc(w, int(y + 2), ARCH_ALT, body)


FIGURES = {
    "hero": hero,
    "features": features,
    "flow": flow,
    "architecture": architecture,
}

# ---------------------------------------------------------------------------
# 書き出しとマークアップ
# ---------------------------------------------------------------------------


def file_name(fig: str, v: Variant, theme: str) -> str:
    mark = "" if v.name == "wide" else f"-{v.name}"
    return f"{fig}{mark}-{theme}.svg"


def alt_of(fig: str) -> str:
    svg = FIGURES[fig](VARIANTS[0], THEMES["light"])
    start = svg.index("<title>") + len("<title>")
    return svg[start : svg.index("</title>")]


def markup(fig: str) -> str:
    """版ごとの <picture> を隙間なく並べる。

    1つ目の <source> は、その版を使わない画面幅で幅0の hide.svg に差し替えて消す。
    2つ目の <source> はダークのテーマの条件だけを持つ。GitHub は外観を固定した利用者に
    テーマの条件を書き換えるため、幅とテーマの条件を1つの <source> に書かない。
    代替テキストは最初の <picture> にだけ付け、読み上げが重ならないようにする。
    """
    parts = []
    for i, v in enumerate(VARIANTS):
        alt = escape(alt_of(fig), quote=True) if i == 0 else ""
        width = ' width="100%"' if v.full_width else ""
        parts.append(
            "<picture>"
            f'<source media="{v.hide_media}" srcset="{IMAGE_PATH}/hide.svg" width="0" height="0">'
            f'<source media="(prefers-color-scheme: dark)" srcset="{IMAGE_PATH}/{file_name(fig, v, "dark")}">'
            f'<img src="{IMAGE_PATH}/{file_name(fig, v, "light")}"{width} alt="{alt}">'
            "</picture>"
        )
    return "".join(parts)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "hide.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>\n', encoding="utf-8"
    )
    for fig, draw in FIGURES.items():
        for v in VARIANTS:
            for theme, t in THEMES.items():
                (OUT_DIR / file_name(fig, v, theme)).write_text(draw(v, t), encoding="utf-8")
    if "--markup" in sys.argv:
        for fig in FIGURES:
            print(f"<!-- {fig} -->")
            print(markup(fig))
            print()


if __name__ == "__main__":
    main()
