#!/usr/bin/env bash
# issue 自動対応パイプラインのラベルを作る（すでにあれば色と説明を上書きする）
# 使い方: bash scripts/issue-pipeline/setup-labels.sh [owner/repo]
# 前提: gh CLI にログイン済みで、対象リポジトリに書き込み権限があること
set -euo pipefail

REPO="${1:-kotyabuchi/scenario-manager}"

create() {
  gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force
}

create "起票"       "c5def5" "Claude に調査を頼む（付けると自動で調査が始まる）"
create "調査中"     "fbca04" "Claude が調査している"
create "調査済み"   "0e8a16" "調査結果がコメントにある。方針でよければ「承認済み」を付ける"
create "承認済み"   "1d76db" "実装してよい（付けると自動で実装が始まる）"
create "作業中"     "fbca04" "Claude が実装している"
create "レビュー中" "5319e7" "Claude が PR を作った。レビューとマージ待ち"
create "完了"       "0e8a16" "PR がマージされた"
create "要確認"     "d93f0b" "Claude が止まった。コメントを読んで回答・指示が必要"
create "前提待ち"   "bfd4f2" "前提の issue / PR が片付くまで待っている（自動で付け外しする）"

echo "ラベルを用意しました: $REPO"
