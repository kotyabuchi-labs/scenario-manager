---
name: pr-artifact
description: 構成が変わる PR に、変更前後の構成図（Mermaid）を GitHub の PR の Artifacts タブへ「Architecture」として公開する。PR を作ったあと、データの流れ・層・部品の分け方が変わるときに使う。「構成図を付けて」「Architecture を公開」「pr-artifact」で起動。画面の見比べ（Visual Diff）は CI が自動で付けるので対象外。
argument-hint: "<PR 番号>"
---

# PR に構成図を付ける（/pr-artifact）

GitHub の PR の Artifacts タブ（公開プレビュー）に、変更前後の構成を Mermaid の図で添える。レビューする人が、コードを読む前に「何がどうつながり直したか」を掴めるようにするため。

画面の見た目の変化（Visual Diff）は CI（`.github/workflows/pr-visual-diff.yml`）が自動で付ける。このスキルでは扱わない。

## 付けるかどうか

次のどれかに当たる PR にだけ付ける。当たらなければ付けない（図が無い方が読みやすい）。

| 付ける | 付けない |
|--------|---------|
| データの流れが変わる（新しい Server Action・RPC・テーブル、呼び出しの順序の変更） | 1つの部品の中だけの修正、文言・スタイルの調整 |
| 層や責務の分け方が変わる（`page.tsx`・`viewModel.ts`・`adapter.ts`・`_components/` の間で処理を移す） | テストだけ・ドキュメントだけの変更 |
| 3ファイル以上にまたがって、部品・モジュールのつながりが変わる | 依存の更新、機械的な置き換え |
| CI・品質ゲート・開発用の道具の流れが変わる | |

## 書き方

`test-results/pr-artifacts/architecture.md`（git の管理外）に書く。

~~~~markdown
# 構成図: <PR の目的を一言で>

<この PR で構成がどう変わるかを1〜2文で>

## 変更前

```mermaid
flowchart LR
  ...
```

## 変更後

```mermaid
flowchart LR
  ...
```

## 変わる所

| 場所 | 変更 |
|------|------|
| `src/app/(main)/...` | ... |
~~~~

- 新しく足す仕組みで「変更前」が無いときは、変更後の図だけにして「変更前」の節を省く。
- 図は変更に関わる部分だけを描く。アプリ全体を描かない。ノードは 15 個程度までにする。
- ノードの名前はファイル名・関数名など、コードで探せる名前にする。変更したノードは `:::changed`（`classDef changed stroke-width:3px`）で目立たせる。
- 色だけで区別しない（線の太さやラベルでも示す）。
- 図の種類は `flowchart` を基本にし、呼び出しの順序が要点なら `sequenceDiagram` を使う。
- タブでは Mermaid がそのまま図として描かれる（2026-12-16 確認）。

## 公開する

PR の最後の push のあとに公開する（公開先の commit は PR の今の head になる）。

```bash
pnpm pr-artifact:publish --repo kotyabuchi-labs/scenario-manager --pr <PR 番号> --name Architecture --file test-results/pr-artifacts/architecture.md
```

- 同じ名前（`Architecture`）で公開し直すと上書きされる。構成が変わる push をしたら書き直して公開し直す。変わらない push では公開し直さなくてよい（タブは最後の版を「N commit behind」と添えて出し続ける）。
- PR が閉じている、または公開の途中で head が進んだときは、公開せずにその旨を表示する。
- Artifacts タブを見るには、GitHub の Feature preview で「Pull Request Artifacts」を有効にする。

## issue の自動対応（GitHub Actions）では

実装の段の Claude は `gh api` を使えない。構成図を `test-results/pr-artifacts/architecture.md` に書くだけにする。PR を作ったあと、ワークフローのステップがそのファイルを見つけて公開する。
