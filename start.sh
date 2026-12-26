#!/usr/bin/env bash
set -e
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22.13 or newer is required. Install it from https://nodejs.org/" >&2
  exit 1
fi
node -e "const [a,b]=process.versions.node.split('.').map(Number); if(a<22 || (a===22 && b<13)){console.error('Node.js 22.13 or newer is required.');process.exit(1)}"
if [ ! -d node_modules ]; then npm ci; fi
[ -f .env ] || cp .env.example .env
npm start
