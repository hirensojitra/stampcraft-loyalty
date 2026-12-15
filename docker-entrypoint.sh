#!/bin/sh
set -e

echo "[stampcraft] syncing database schema…"
npx prisma db push --skip-generate

if [ "$SEED_ON_START" = "true" ]; then
  echo "[stampcraft] seeding default data…"
  npx tsx prisma/seed.ts
fi

echo "[stampcraft] starting on port ${PORT:-3000}"
exec npx next start -p "${PORT:-3000}"
