#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ -f .env ]; then
  exec node --env-file=.env server.js
else
  exec npm start
fi
