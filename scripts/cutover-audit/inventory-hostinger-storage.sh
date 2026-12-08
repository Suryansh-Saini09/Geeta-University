#!/usr/bin/env bash
# Read-only Hostinger SSH inventory script for MEDIA_STORAGE_ROOT
# Usage on Hostinger SSH:
#   bash inventory-hostinger-storage.sh [MEDIA_STORAGE_ROOT] > hostinger-storage-inventory.tsv
# Safe & strictly read-only: only runs find/stat on MEDIA_STORAGE_ROOT.

set -euo pipefail

ROOT="${1:-${MEDIA_STORAGE_ROOT:-${MEDIA_STORAGE_DIR:-/home/u232028417/media_storage}}}"

if [ ! -d "$ROOT" ]; then
  echo "ERROR: Directory does not exist: $ROOT" >&2
  echo "Try passing MEDIA_STORAGE_ROOT explicitly or check Hostinger hPanel env vars." >&2
  exit 1
fi

echo -e "storage_key\tsize_bytes\tmtime_iso\tsha256"
find "$ROOT" -type f -print0 | while IFS= read -r -d '' file; do
  rel="${file#"$ROOT"/}"
  size=$(stat -c '%s' "$file" 2>/dev/null || wc -c < "$file")
  mtime=$(stat -c '%y' "$file" 2>/dev/null || date -r "$file" '+%Y-%m-%d %H:%M:%S')
  sha=$(sha256sum "$file" 2>/dev/null | awk '{print $1}' || echo "")
  printf "%s\t%s\t%s\t%s\n" "$rel" "$size" "$mtime" "$sha"
done | sort
