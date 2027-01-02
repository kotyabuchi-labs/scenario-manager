#!/usr/bin/env bash
# 移す前と後の画面を見比べる準備をする（クラウドのコンテナ用。PC では使わない）。
#
#   bash scripts/spa-parity/up.sh                 # 専用の DB とデータ、移す前のアプリ（3100 番）
#   bash scripts/spa-parity/up.sh after           # いまの作業ツリーのアプリ（3200 番）。直すたびに流す
#   pnpm exec tsx scripts/spa-parity/run.ts       # 撮って比べる
#   bash scripts/spa-parity/up.sh down            # 全部止めて消す
#
# 接続先は /tmp/spa-parity/env にだけ書き、リポジトリの .env は読み書きしない。
set -euo pipefail

ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
WORK=/tmp/spa-parity
BEFORE="${WORK}/before"
PROJECT=spa-parity
export PATH="${HOME}/.local/bin:${PATH}"

# 動いているアプリを、起動したときの番号で止める
stop_app() {
  local pid_file="${WORK}/$1.pid"
  [[ -f "${pid_file}" ]] || return 0
  kill "$(cat "${pid_file}")" 2>/dev/null || true
  rm "${pid_file}"
}

start_app() {
  local name="$1" directory="$2" port="$3"
  stop_app "${name}"
  set -a
  # shellcheck disable=SC1091
  source "${WORK}/env"
  set +a
  (
    cd "${directory}"
    # 移す前の版は、そのコミットの package.json の build で作る
    pnpm run build >"${WORK}/${name}-build.log" 2>&1 ||
      { tail -30 "${WORK}/${name}-build.log" >&2; exit 1; }
    nohup node node_modules/next/dist/bin/next start -p "${port}" \
      >"${WORK}/${name}.log" 2>&1 &
    echo $! >"${WORK}/${name}.pid"
  )
  curl -fs --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null "http://localhost:${port}/about"
  # 同じ番号で前から動いている別のアプリが応えたのを、起動と取り違えない
  kill -0 "$(cat "${WORK}/${name}.pid")" || { tail -5 "${WORK}/${name}.log" >&2; exit 1; }
  echo "起動しました: ${name}（http://localhost:${port}）"
}

start_database() {
  bash "${ROOT}/scripts/cloud/prepare-docker-gate.sh"
  # shellcheck disable=SC1091
  source "${ROOT}/scripts/lib/supabase-images.sh"
  export SUPABASE_INTERNAL_IMAGE_REGISTRY="${IMAGE_REGISTRY}"
  mkdir -p "${WORK}/db"
  supabase stop --workdir "${WORK}/db" --project-id "${PROJECT}" --no-backup >/dev/null 2>&1 || true
  cp -r "${ROOT}/supabase" "${WORK}/db/"
  # 使うのは DB・認証・読み書きの入口だけ。ほかはイメージを取れないので切る
  sed -i -E "s/^project_id = .*/project_id = \"${PROJECT}\"/
    /^\[(realtime|studio|inbucket|storage|edge_runtime|analytics)\]/,/^enabled = /s/^enabled = true/enabled = false/" \
    "${WORK}/db/supabase/config.toml"
  supabase start --workdir "${WORK}/db" \
    -x imgproxy,vector,postgres-meta,supavisor \
    >"${WORK}/db.log" 2>&1 || { tail -30 "${WORK}/db.log" >&2; exit 1; }
  # env は、データまで入ってから置く（途中で止まったら、次は最初からやり直す）
  {
    supabase status --workdir "${WORK}/db" -o env 2>/dev/null |
      sed -n 's/^API_URL=/NEXT_PUBLIC_SUPABASE_URL=/p; s/^ANON_KEY=/NEXT_PUBLIC_SUPABASE_ANON_KEY=/p; /^SERVICE_ROLE_KEY=/p'
    echo "DB_CONTAINER=supabase_db_${PROJECT}"
  } >"${WORK}/env.new"
  set -a
  # shellcheck disable=SC1091
  source "${WORK}/env.new"
  set +a
  (cd "${ROOT}" && pnpm exec tsx scripts/spa-parity/seed.ts)
  mv "${WORK}/env.new" "${WORK}/env"
  echo "DB とデータを用意しました"
}

case "${1:-before}" in
before)
  mkdir -p "${WORK}"
  [[ -f "${WORK}/env" ]] || start_database
  git -C "${ROOT}" fetch -q origin vite-hono
  base="$(git -C "${ROOT}" merge-base origin/vite-hono HEAD)"
  if [[ -d "${BEFORE}" ]]; then
    git -C "${BEFORE}" checkout -q -- next.config.ts
    git -C "${BEFORE}" checkout -q --detach "${base}"
  else
    git -C "${ROOT}" worktree add -q --detach "${BEFORE}" "${base}"
  fi
  # 手元の Next.js は画像を縮めるが、本番は元の画像をそのまま出すので、本番にそろえて比べる
  sed -i 's/^  images: {$/  images: {\n    unoptimized: true,/' "${BEFORE}/next.config.ts"
  (cd "${BEFORE}" && pnpm install --frozen-lockfile --prefer-offline >"${WORK}/install.log" 2>&1)
  start_app before "${BEFORE}" 3100
  ;;
after) start_app after "${ROOT}" 3200 ;;
down)
  stop_app before
  stop_app after
  supabase stop --workdir "${WORK}/db" --no-backup
  [[ ! -d "${BEFORE}" ]] || git -C "${ROOT}" worktree remove --force "${BEFORE}"
  rm -r /tmp/spa-parity
  ;;
*)
  echo "使い方は、このファイルの先頭を見てください" >&2
  exit 1
  ;;
esac
