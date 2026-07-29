#!/usr/bin/env bash
# ────────────────────────────────────────────────────────────────────────────
# Package the SyncTask project into a deployable zip under download/.
# Includes only source + config needed to deploy to Vercel and build the APK.
# Excludes: node_modules, .next, out, .git, dev.log, server.log, env secrets.
# ────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_ROOT="/home/z/my-project"
OUT_DIR="$PROJECT_ROOT/download"
PKG_NAME="synctask-source.zip"
PKG_PATH="$OUT_DIR/$PKG_NAME"

mkdir -p "$OUT_DIR"

# Remove previous bundle if it exists
rm -f "$PKG_PATH"

# Build exclusion list (relative paths for zip -x)
EXCLUDES=(
  "node_modules/*"
  ".next/*"
  "out/*"
  ".git/*"
  "dev.log"
  "server.log"
  "*.log"
  ".env"
  ".env.local"
  "tool-results/*"
  "tests/*"
  "tool-results/*"
  "examples/*"
  "skills/*"
  "scripts/package-synctask.sh"
  "download/synctask-source.zip"
)

cd "$PROJECT_ROOT"

# Build the -x pattern
X_ARGS=""
for pat in "${EXCLUDES[@]}"; do
  X_ARGS="$X_ARGS -x $pat"
done

# Zip project
zip -r -q "$PKG_PATH" \
  src public supabase prisma android \
  package.json package-lock.json bun.lock \
  next.config.ts capacitor.config.ts \
  tsconfig.json tsconfig.tsbuildinfo \
  tailwind.config.ts postcss.config.mjs \
  components.json eslint.config.mjs \
  next-env.d.ts \
  README.md Caddyfile \
  .env.example \
  $X_ARGS 2>/dev/null || true

# Ensure download/synctask folder is also bundled (deploy artifacts)
if [ -d "$PROJECT_ROOT/download/synctask" ]; then
  (cd "$PROJECT_ROOT/download" && zip -r -q "$PKG_NAME" synctask 2>/dev/null) || true
fi

# Final report
SIZE=$(du -h "$PKG_PATH" | cut -f1)
FILES=$(unzip -l "$PKG_PATH" | tail -1 | awk '{print $2}')
echo "✅ Package created: $PKG_PATH"
echo "   Size: $SIZE"
echo "   Files: $FILES"
echo ""
echo "Bundle includes:"
unzip -l "$PKG_PATH" | awk 'NR>3 && $4 != "" {print "  " $4}' | head -25 | sed 's|^|  |'
echo "  ... and more"
