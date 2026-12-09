#!/bin/bash
set -e

# Absolute path of the directory this script lives in
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🔨 Building the frontend..."
cd "$DIR/frontend"
deno install
deno task build

echo "🔨 Packaging the desktop app with Deno..."
cd "$DIR/backend"
deno install
deno desktop -A --include plugins --include ../frontend/dist --include infrastructure/db/migrations main.ts

echo "✅ Build finished! The executable is in the new 'dist/' folder at the root (dist/eutaxia)"
