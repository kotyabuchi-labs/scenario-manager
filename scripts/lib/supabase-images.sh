# 専用 Supabase のイメージの版・取得元・一覧。クラウドの準備と CI の先取りが source して使う。
# shellcheck shell=bash

SUPABASE_IMAGES_ROOT="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"

# CLI の版はゲートが固定している値（environmentSchema.ts）を正とする。
CLI_VERSION="$(grep -oP "cliVersion: z\.literal\('\K[0-9.]+" "${SUPABASE_IMAGES_ROOT}/scripts/e2e/environmentSchema.ts")"

# CLI がイメージを探す取得元は、専用 Supabase の起動が固定している値（environmentProbe.ts）を正とする。
# 手元に置くイメージの名前（<取得元>/supabase/<名前>）をこれに合わせないと、CLI が取り直す。
IMAGE_REGISTRY="$(grep -oP "^const IMAGE_REGISTRY = '\K[^']+" "${SUPABASE_IMAGES_ROOT}/scripts/e2e/environmentProbe.ts")"

# 専用 Supabase が起動する5つのサービス（ほかは environmentProbe.ts で除外している）の
# イメージを、1行に1つ出す（例: supabase/postgres:17.6.1.075）。
# 段の名前は CLI の Dockerfile の FROM ... AS <名前>。
list_images() {
  curl -fsSL --retry 5 --retry-all-errors \
    "https://raw.githubusercontent.com/supabase/cli/v${CLI_VERSION}/pkg/config/templates/Dockerfile" |
    awk '$1 == "FROM" && $3 == "AS" && $4 ~ /^(pg|kong|postgrest|gotrue|storage)$/ { print $2 }'
}
