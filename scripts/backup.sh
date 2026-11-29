#!/bin/sh
# 사용법: SUPABASE_DB_URL='postgresql://…' scripts/backup.sh <저장소 밖의 출력 폴더>
# 백업에는 회원 이름이 들어 있다. 저장소는 공개할 예정이므로 저장소 안에는 만들지 않는다.
set -eu

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL을 설정해 주세요}"
out=${1:?출력 폴더를 적어 주세요}
repo=$(cd "$(dirname "$0")/.." && pwd -P)
out=$(cd "$out" && pwd -P)

case "$out/" in
  "$repo"/*)
    echo "저장소 안에는 백업할 수 없어요: $out" >&2
    exit 1
    ;;
esac

umask 077
file="$out/happyfs-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --schema=public --schema=auth --file="$file" "$SUPABASE_DB_URL"
echo "$file"
