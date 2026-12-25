#!/usr/bin/env bash
# クラウド（Claude Code on the web）のコンテナで、Docker を使う品質ゲートの段
# （test:integration:local・test:e2e:shared-seed:local・quality:changed の専用 Supabase 段）を
# 回せるように準備する。PC では使わない。
#
# クラウドで取れると確かめてある Google の Docker Hub ミラー（mirror.gcr.io）から取り、
# 専用 Supabase の起動で CLI が探す名前（<取得元>/supabase/<名前>）を付け直す。
# CLI は手元にあるイメージを pull しない。
set -euo pipefail

ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
BIN_DIR="${HOME}/.local/bin"

# CLI の版はゲートが固定している値（environmentSchema.ts）を正とする。
CLI_VERSION="$(grep -oP "cliVersion: z\.literal\('\K[0-9.]+" "${ROOT}/scripts/e2e/environmentSchema.ts")"

# CLI がイメージを探す取得元は、専用 Supabase の起動が固定している値（environmentProbe.ts）を正とする。
# 手元に置くイメージの名前（<取得元>/supabase/<名前>）をこれに合わせないと、CLI が取り直す。
IMAGE_REGISTRY="$(grep -oP "^const IMAGE_REGISTRY = '\K[^']+" "${ROOT}/scripts/e2e/environmentProbe.ts")"

start_dockerd() {
  if docker info >/dev/null 2>&1; then
    return
  fi
  echo "dockerd を起動します"
  nohup dockerd >/tmp/dockerd.log 2>&1 &
  for _ in $(seq 1 30); do
    docker info >/dev/null 2>&1 && return
    sleep 1
  done
  echo "dockerd が起動しませんでした（/tmp/dockerd.log）" >&2
  exit 1
}

install_cli() {
  if [[ "$(supabase --version 2>/dev/null || true)" == "${CLI_VERSION}" ]]; then
    return
  fi
  echo "Supabase CLI ${CLI_VERSION} を ${BIN_DIR} に入れます"
  mkdir -p "${BIN_DIR}"
  local tmp
  tmp="$(mktemp -d)"
  curl -fsSL -o "${tmp}/cli.tgz" \
    "https://github.com/supabase/cli/releases/download/v${CLI_VERSION}/supabase_linux_amd64.tar.gz"
  tar -xzf "${tmp}/cli.tgz" -C "${tmp}" supabase
  install -m 0755 "${tmp}/supabase" "${BIN_DIR}/supabase"
  rm -rf "${tmp}"
}

# 専用 Supabase が起動する5つのサービス（ほかは environmentProbe.ts で除外している）の
# イメージを、1行に1つ出す（例: supabase/postgres:17.6.1.075）。
# 段の名前は CLI の Dockerfile の FROM ... AS <名前>。
list_images() {
  curl -fsSL --retry 5 --retry-all-errors \
    "https://raw.githubusercontent.com/supabase/cli/v${CLI_VERSION}/pkg/config/templates/Dockerfile" |
    awk '$1 == "FROM" && $3 == "AS" && $4 ~ /^(pg|kong|postgrest|gotrue|storage)$/ { print $2 }'
}

pull_images() {
  list_images |
    while read -r image; do
      local target="${IMAGE_REGISTRY}/supabase/${image##*/}"
      if docker image inspect "${target}" >/dev/null 2>&1; then
        echo "取得済み: ${target}"
        continue
      fi
      # ミラーは混むと 429 を返すので、間を空けて取り直す。
      local attempt
      for attempt in 1 2 3 4; do
        docker pull -q "mirror.gcr.io/${image}" && break
        [[ "${attempt}" == 4 ]] && exit 1
        sleep $((attempt * 15))
      done
      docker tag "mirror.gcr.io/${image}" "${target}"
      echo "取得: ${target}"
    done
}

# runner は子プロセスに PLAYWRIGHT_BROWSERS_PATH を渡さないため、既定の置き場所に
# コンテナに入っている Chromium を Playwright が期待する版の名前で置く。
link_playwright_browsers() {
  local cache="${HOME}/.cache/ms-playwright"
  mkdir -p "${cache}"
  (cd "${ROOT}" && pnpm exec playwright install --dry-run chromium) |
    awk '/Install location:/ { print $3 }' |
    while read -r expected; do
      local name prefix found
      name="$(basename "${expected}")"
      [[ -e "${cache}/${name}" ]] && continue
      prefix="${name%-*}"
      found="$(find /opt/pw-browsers -maxdepth 1 -name "${prefix}-[0-9]*" | sort -V | tail -1)"
      if [[ -z "${found}" ]]; then
        echo "${name} に使える版が /opt/pw-browsers にありません" >&2
        exit 1
      fi
      ln -sfn "${found}" "${cache}/${name}"
      echo "リンク: ${cache}/${name} -> ${found}"
    done
}

start_dockerd
install_cli
pull_images
link_playwright_browsers

echo "準備できました。PATH に ${BIN_DIR} と Node 24 を入れてからゲートを実行してください。"
