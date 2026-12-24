#!/usr/bin/env bash
# CI で、専用 Supabase のイメージを起動の前に取っておく。
#
# supabase start に任せると、レジストリの混雑で取得に失敗したときに、理由が残らないまま
# job が落ちる。ここで取得先を替えながら取り直し、失敗の理由もログに出す。
# CLI は、起動で指定した取得元の名前（<取得元>/supabase/<名前>）のイメージが手元にあれば pull しない。
set -euo pipefail

ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
# shellcheck source=scripts/lib/supabase-images.sh
source "${ROOT}/scripts/lib/supabase-images.sh"

IMAGE_REGISTRY="$(supabase_image_registry "${ROOT}")"
# public.ecr.aws は CI の共用 IP で匿名取得の上限に当たりやすいので、控えに回す。
REGISTRIES=("${IMAGE_REGISTRY}/supabase" public.ecr.aws/supabase)
MAX_ROUNDS=4
PULL_TIMEOUT=180

pull_image() {
  local name="$1" target="${IMAGE_REGISTRY}/supabase/$1" round registry
  for ((round = 1; round <= MAX_ROUNDS; round++)); do
    for registry in "${REGISTRIES[@]}"; do
      if timeout "${PULL_TIMEOUT}" docker pull -q "${registry}/${name}"; then
        [[ "${registry}/${name}" == "${target}" ]] || docker tag "${registry}/${name}" "${target}"
        return
      fi
      echo "取得に失敗: ${registry}/${name}（${round}/${MAX_ROUNDS} 回目）"
    done
    ((round == MAX_ROUNDS)) || sleep $((round * 10))
  done
  echo "::error::Supabase のイメージを取得できません: ${name}"
  return 1
}

images="$(list_supabase_images "${ROOT}")"
if [[ "$(wc -l <<<"${images}")" -ne 5 ]]; then
  echo "::error::Supabase のイメージの一覧が5件ではありません"
  exit 1
fi

pids=()
while read -r image; do
  pull_image "${image##*/}" &
  pids+=("$!")
done <<<"${images}"
status=0
for pid in "${pids[@]}"; do wait "${pid}" || status=1; done
exit "${status}"
