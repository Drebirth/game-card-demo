#!/bin/sh
set -e

mkdir -p /app/data /app/public/audio
npx prisma db push --skip-generate

exec node src/server.js
