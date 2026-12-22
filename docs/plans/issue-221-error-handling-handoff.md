# エラーハンドリング整備の引き継ぎ

- 元の課題 [#221](https://github.com/kotyabuchi-labs/scenario-manager/issues/221)
- 共通要件・検証基盤の追跡課題 [#232](https://github.com/kotyabuchi-labs/scenario-manager/issues/232)
- 作業ブランチ `feat/issue-221-common-errors`
- 調査基点 `423ab8647b817f9370bdfb4d456e67a425a695a2`

## 背景と方針

`getUser()` の失敗と未ログインを区別できず、DB障害も利用者が存在しない状態として扱う箇所がある。通知・セッション・シナリオのBFFに加え、画面、Action、HTTP API、RPC、Workerも調査した。エラー時の基本的な振る舞いと各画面固有の要件を定義し、画面や入口ごとの充足を検証できる仕組みを先に整える。

- 未認証、登録行なし、問い合わせ失敗、認可拒否を区別する。共通の結果型と呼出元の表示・応答を揃える。
- 読み取り失敗と空データ、書き込み失敗と不確定な保存結果を区別する。再試行、入力保持、楽観更新の復元、原子性を処理の責務に応じて検証する。
- 共通要件を適用先単位に紐づけ、既存テストのassertionを確認する。共通ロジックUTと入口の接続の証拠を組み合わせ、実DBや実画面が必要な条件ではIntegrationやBrowser/Storybookを使う。

## 調査で確認した主な問題

| 領域 | 調査結果・不足要件 |
|---|---|
| 認証・利用者取得 | 通知のviewModel/actions、通知要約API、セッションのadapter/API、シナリオのactionsで認証/DB問い合わせに失敗しても、未ログイン・利用者なしの扱いになる経路がある。#221の完了条件に対応する |
| 通知 | ベル・一覧の取得失敗を未読0件・空一覧として扱う経路への要件が不足。初回取得と再取得を区別し、直前の通知を保持する |
| フィードバック | 詳細、コメント、投票状態、統合先、スクリーンショット参照の取得失敗を区別する固有要件を追加 |
| シナリオ | お気に入り状態の取得失敗、レビュー件数の取得失敗を未登録・0件と区別する固有要件を追加 |
| セッション・募集 | 管理権限や日程ワークスペースの確認失敗、一覧・履歴・作成の障害条件を明示 |
| ホーム・ユーザー・Discord | ホームの読み取り、公開プロフィールmetadata、Discordのチャンネル作成・復旧・通知送信などの失敗条件を明示 |

各行の詳細な対象・理由・既存テスト候補は分類表と各機能の要件書で照合する。共通要件を適用する判断だけでは、現在の実装の不足やテストの結果を断定できないため、後続C/Dで失敗分岐とassertionを確認する。

## 成果物と到達点

| 資料 | 内容 |
|---|---|
| [共通要件](../../.claude/requirements/requirements-common.md) | 共通エラー分類・表示・復旧の34 criteria。各画面の要件書にも固有の不足条件を追記済み |
| [検証基盤の初期設計](common-criteria-coverage.md) | scope、既存契約・case・台帳への関連付け。初期実装済み |
| [適用先分類の集計と根拠](common-error-application-classification.md) | 適用2,018組、非適用5,808組、未判定0組。既存紐付け9組と候補389組の扱い |
| [分類表](common-error-application-classification.tsv) | 7,826組の対象ID・criterion・判定・根拠・検証レイヤー・既存テスト候補 |
| [共有UT・複合証拠の設計](common-criteria-shared-test-evidence.md) | 新台帳、証拠ID、直接証拠と共通ロジック＋配線の証拠、CI実行結果の照合。レビュー・実装待ち |

初期基盤は `scripts/e2e/scopedCriteria.ts`、`criteriaCoverage.ts`、`staticGate.ts`、`e2e/ledger/schema.ts`、要件ビューアを更新し、既存契約に非適用4,016組、既存caseに証拠9組（6 case・10実行条件）を記録した。残る適用予定2,009組と通常契約のない非適用1,792組は分類表にある。これら3,801組を現行台帳は未分類と表示する。分類表の候補は充足済みとして扱わない。

初期調査時の静的ゲートは指摘0、登録実行629、変更台帳69ファイルのBiome検査成功。全体実行品質ゲートとアプリ本体の実装は未実施。新しい共有証拠設計は初期基盤を置き換える計画である。

## 作業の分担

| パッケージ | 着手条件 | 成果・完了条件 |
|---|---|---|
| A 設計レビュー | 現在 | 共有UT設計のschema・証拠identity・実行receipt・移行手順・差分CIをレビューして確定 |
| B 共通検証基盤 | A | `e2e/ledger/common-criteria/` とUT証拠の収集・判定・実行結果照合を実装し、7,826組の初期分類と既存9組の証拠を移行。静的検査と基盤テストを通す |
| C 既存証拠の再利用 | B | 389組の候補を機能別に確認し、失敗条件およびassertionが一致するものを登録。未検証を記録し、実行重複を防ぐ |
| D 個別要件・失敗条件の精査 | A | 機能別に適用2,018組を具体的条件へ展開し、各画面固有の不足を確定。後続実装Issueの範囲を決める |
| E エラーハンドリング実装 | B・該当機能のC/D | #221の認証・利用者取得を含め、BFFと画面の必要な振る舞いを実装、テストを追加・再利用、品質ゲートを通す |

C・D・Eは認証/プロフィール、通知、シナリオ、セッション/募集/日程、フィードバック、ホーム/ユーザー/Discord/Workerの機能単位で担当を分けられる。共通ロジック・台帳スキーマ・CI変更はB担当が統合する。担当者は分類表の対象ID・criterion IDで範囲を明記し、変更した証拠と残る不足を #232 または後続Issueに記録する。

## 再開方法

別の担当者は作業ブランチを取得し、自分の作業用ブランチ・worktreeを作る。共同編集する場合はパッケージ単位で分岐し、依存先の変更が確定してから統合する。

```powershell
git fetch origin feat/issue-221-common-errors
git worktree add -b feat/issue-232-review-common-evidence .claude/worktrees/issue-232-review-common-evidence origin/feat/issue-221-common-errors
Set-Location .claude/worktrees/issue-232-review-common-evidence
pnpm install --frozen-lockfile
pnpm prepare
```

検証時は `git merge-base origin/main HEAD` の分岐点を確認し、`pnpm e2e:ledger:update`、`pnpm e2e:ledger:check --base <分岐点>`、必要な基盤テスト、`pnpm quality:changed --base <分岐点>` を実行する。main取り込みが必要な場合は、inventoryと台帳を更新して分類の増減をレビューする。

分離時には別作業のDiscord DMオンボーディングの変更を除外し、認証要件の書式移行と共通エラーハンドリングに関する部分を取り込んだ。プロフィール・通知の要件もエラーハンドリングに関する差分のみ抽出した。専用worktree内で `pnpm e2e:ledger:update` が成功し、scope付き不足は3,801組のまま、通常要件と合わせた不足IDは1,126件となった。
