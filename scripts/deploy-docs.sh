#!/usr/bin/env bash
# Deploy the docs site to the VPS, auto-stamping each page with the current
# commit + date so the published docs never silently drift from the codebase.
#
#   scripts/deploy-docs.sh
#
# Requires: an SSH host alias `hostinger` (root@the VPS) and rsync.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$REPO_ROOT/docs/site"
HOST="${DOCS_HOST:-hostinger}"
DEST="${DOCS_DEST:-/var/www/dashboard.datallmai.com/docs}"

SHA="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
DATE="$(date +%Y-%m-%d)"
STAMP="<br><span style=\"color:#6b7384;font-size:12px;\">Docs generated from commit <code>${SHA}</code> · ${DATE}</span>"

# Stamp into a temp copy so the repo working tree isn't churned on every deploy.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp "$SRC"/*.html "$TMP"/

STRIP='s|<br><span[^>]*>Docs generated from commit.*</span>||'
for f in "$TMP"/*.html; do
  # Strip any previous stamp span (NOT the whole line — that would delete </footer>),
  # then insert the fresh one before </footer>.
  sed -i '' "$STRIP" "$f" 2>/dev/null || sed -i "$STRIP" "$f"
  sed -i '' "s|</footer>|${STAMP}</footer>|" "$f" 2>/dev/null || sed -i "s|</footer>|${STAMP}</footer>|" "$f"
done

echo "Deploying docs (commit ${SHA} · ${DATE}) → ${HOST}:${DEST}"
rsync -az "$TMP"/ "$HOST:$DEST/"
ssh "$HOST" "chown -R www-data:www-data '$DEST'"

echo "Verifying…"
ssh "$HOST" 'for p in docs/ docs/demo.html docs/interview.html; do printf "  %-20s " "$p"; curl -s -o /dev/null -w "HTTP %{http_code}\n" "https://dashboard.datallmai.com/$p"; done'
echo "Done."
