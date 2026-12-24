# 専用 Supabase が使うイメージの一覧。CI とクラウドの準備スクリプトから source する。

# CLI の版はゲートが固定している値（environmentSchema.ts）を正とする。
supabase_cli_version() {
  grep -oP "cliVersion: z\.literal\('\K[0-9.]+" "$1/scripts/e2e/environmentSchema.ts"
}

# CLI がイメージを探す取得元は、専用 Supabase の起動が固定している値（environmentProbe.ts）を正とする。
# 手元に置くイメージの名前（<取得元>/supabase/<名前>）をこれに合わせないと、CLI が取り直す。
supabase_image_registry() {
  grep -oP "^const IMAGE_REGISTRY = '\K[^']+" "$1/scripts/e2e/environmentProbe.ts"
}

# 専用 Supabase が起動する5つのサービス（ほかは environmentProbe.ts で除外している）の
# イメージを、1行に1つ出す（例: supabase/postgres:17.6.1.075）。
# 段の名前は CLI の Dockerfile の FROM ... AS <名前>。
list_supabase_images() {
  local version
  version="$(supabase_cli_version "$1")"
  curl -fsSL --retry 5 --retry-all-errors \
    "https://raw.githubusercontent.com/supabase/cli/v${version}/pkg/config/templates/Dockerfile" |
    awk '$1 == "FROM" && $3 == "AS" && $4 ~ /^(pg|kong|postgrest|gotrue|storage)$/ { print $2 }'
}
