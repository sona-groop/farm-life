#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/FarmLife-Linux.tar.gz
# dist/FarmLife-Linux-Installer.sh, and the web version, dist/FarmLife-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "farm-life" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=FarmLife/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/FarmLife" -type f -exec chmod a-x {} +
chmod +x "$W/FarmLife/farm-life" "$W/FarmLife"/scripts/*.sh
tar czf "$OUT/FarmLife-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" FarmLife
cp scripts/linux-installer.sh "$OUT/FarmLife-Linux-Installer.sh"
(cd "$W/FarmLife/www" && zip -qr - .) > "$OUT/FarmLife-Web.zip"
echo "Made $OUT/FarmLife-Web.zip, $OUT/FarmLife-Linux.tar.gz and $OUT/FarmLife-Linux-Installer.sh from $TAG."
