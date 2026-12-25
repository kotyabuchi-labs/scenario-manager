---
name: build-feature
description: 機能名や GitHub Issue の番号を受け取り、要件定義 → 画面モック → 計画 → criteria ごとの TDD → PR までを、.claude/rules/tdd-workflow.md の順に進める入口。新しい機能のほか、既存の機能の振る舞いを変える・足す依頼にも使う。「機能を開発して」「〇〇を追加して」「〇〇の△△を□□にして」「〇〇できるようにして」「〇〇の仕様を変えて」「build-feature」「プラン立てて実装して」で起動。不具合の修正は /fix-bug、約束の変わらない見た目の調整やリファクタリングには使わない。
argument-hint: "[機能名 | Issue番号]"
---

# Build Feature — 機能を作る・変えて PR まで進める入口

流れの正本は `.claude/rules/tdd-workflow.md`。このスキルは、その①〜⑥を順に呼び、どこまで済んでいるかを見て途中から始める。各段の中身はそれぞれのスキルに任せ、ここに書き写さない。

## Step 1. 対象と現在地を決める

| 入力 | 解釈 |
|------|------|
| 機能名 | `.claude/requirements/requirements-{機能}*.md`、`docs/plans/`、`gh issue list --search` で関連を探す |
| Issue 番号（`#18`） | `gh issue view` で内容を読み、対応する要件定義書と計画を探す |
| 空 | open な Issue と `docs/plans/` の進行中の計画から候補を示して選んでもらう |

次の順に確かめ、最初に欠けている段から始める（済んでいる段は飛ばす）。

1. 新形式の要件定義書（```criteria ブロックがあり、`pnpm requirements:check` が通る）があるか → 無ければ ①。既存の機能を変えるときは、変える約束がその要件定義書の criteria にあるかを見る。無い・旧形式・要件定義書が無いときの①の範囲は `tdd-workflow.md` の「既存の機能を変える」
2. 要件定義書の「画面モック」に URL があるか（UI のある機能だけ） → 無ければ ②
3. 規模が3ファイル以上か100行以上で、承認済みの計画書（Step ごとに満たす criteria の ID）があるか → 無ければ ③
4. 計画の未完了の Batch → ④

## Step 2. 各段を呼ぶ

| 段 | 呼ぶもの | 次に進む条件 |
|----|---------|-------------|
| ① 要件定義 | `/requirements` | 状態が「確定」になり、検査が通る |
| ② 画面モック | `/mock-design` | ユーザーがモックを承認し、URL を要件定義書に書いた |
| ③ 計画 | `Plan` エージェント → `/review-plan` → `/apply-plan-review` | 必須の指摘が無くなり、ユーザーが計画を承認した |
| ④ 実装 | `/exec-plan`（計画が無い小さな変更は、criteria を1件ずつ `/gen-test` → 内側の TDD を自分で回す） | すべての Batch がコミットされた |
| ⑤ 最終確認・⑥ PR | `tdd-workflow.md` の⑤⑥ | PR を作った |

- ①②③の終わりではユーザーの承認を待つ。④の Batch の間は確認せずに進める（コミットの承認は別）。
- 実装をサブエージェントや Codex に任せない（`tdd-workflow.md` の「内側の TDD の決まり」）。

## Step 3. 完了報告

- PR の URL、満たした criteria と、不足として残した criteria（ID と理由。⑤のとおり Issue にしたもの）
- 対応した Issue があれば、develop に入ったら閉じるようコメントする（`gh issue comment`）
