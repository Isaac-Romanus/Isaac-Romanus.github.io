#!/bin/sh
set -eu

mkdir -p /data /data/uploads /data/backups
chown -R appuser:appuser /data
chmod 700 /data

exec setpriv --reuid=appuser --regid=appuser --init-groups -- "$@"
