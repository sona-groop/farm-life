#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/FarmingLife-Linux.tar.gz
# dist/FarmingLife-Linux-Installer.sh, and the web version, dist/FarmingLife-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "farming-life" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=FarmingLife/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/FarmingLife" -type f -exec chmod a-x {} +
chmod +x "$W/FarmingLife/farming-life" "$W/FarmingLife"/scripts/*.sh
tar czf "$OUT/FarmingLife-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" FarmingLife
cp scripts/linux-installer.sh "$OUT/FarmingLife-Linux-Installer.sh"
(cd "$W/FarmingLife/www" && zip -qr - .) > "$OUT/FarmingLife-Web.zip"
echo "Made $OUT/FarmingLife-Web.zip, $OUT/FarmingLife-Linux.tar.gz and $OUT/FarmingLife-Linux-Installer.sh from $TAG."
