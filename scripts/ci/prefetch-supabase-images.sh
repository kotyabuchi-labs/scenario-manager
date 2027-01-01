#!/usr/bin/env bash
# CI で、専用 Supabase が使うイメージを job の最初から裏で取り始める。
# 依存の復元や計画の照合をしている間に取り終え、`supabase start` が取得を待つ時間を無くすため。
# CLI は手元にあるイメージを pull しない。ここで失敗しても、CLI が今までどおり自分で取る。
set -euo pipefail

source "$(dirname "$0")/../lib/supabase-images.sh"

list_images |
  sed 's|.*/||' |
  xargs -P 4 -I {} docker pull -q "${IMAGE_REGISTRY}/supabase/{}"
