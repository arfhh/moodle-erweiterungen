#!/bin/bash
# Baut die Chrome- und Edge-Fassung (keine Firefox-Fassung: dort fehlt der Ordnerzugriff) und packt
# beide mit der README zu dist/scorm-lernpaket-editor.zip im Repo-Wurzelordner.
# Aufruf: bash scripts/paketieren.sh   (oder: npm run paket)
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"; cd "$DIR"
NAME="scorm-lernpaket-editor"; OUT="Erweiterung"
for b in chrom edge; do rm -rf "$OUT/$NAME-$b"; done
npm run build-all
cp "README.md" "$OUT/README.md"
WORK="${TMPDIR:-/tmp}/zipwork.$$"; rm -rf "$WORK"; mkdir -p "$WORK/staging/$OUT" "$WORK/out"
(cd "$OUT" && find . \( -name '.DS_Store' -o -name '*.bak' \) -prune -o -type f -print) | sed 's|^\./||' | while read -r f; do
  mkdir -p "$WORK/staging/$OUT/$(dirname "$f")"; cp "$OUT/$f" "$WORK/staging/$OUT/$f"
done
(cd "$WORK/staging" && zip -q -r -X "$WORK/out/$NAME.zip" "$OUT")
mkdir -p "$DIR/../dist"; cp "$WORK/out/$NAME.zip" "$DIR/../dist/$NAME.zip"; rm -rf "$WORK"
echo "✔ dist/$NAME.zip"
