#!/bin/sh
# Daily SQLite backup. Safe to run before deploy from a local checkout,
# and later from cron on the single app machine:
#   15 3 * * * /app/apps/web/scripts/backup-daily.sh
set -eu
cd "$(dirname "$0")/.."
npm run backup
