#!/usr/bin/env bash
set -eu
umask 077
cd "$(dirname "$0")"
root="$PWD"
nodebin="$(node -p 'process.execPath')"
test -f "$root/monitor.mjs"
test -f "$root/.env"
mkdir -p .usage passenger/tmp
node --input-type=module -e "import {openStore} from './store.mjs';openStore().close()"
touch passenger/tmp/restart.txt
line="* * * * * $nodebin $root/monitor.mjs >/dev/null 2>&1"
echo "Cron entry: $line"
if ! command -v crontab >/dev/null; then
 echo 'Add the entry in cPanel Cron Jobs instead.'; exit 1
fi
tmp=$(mktemp -d)
trap 'rm -f "$tmp/old" "$tmp/error" "$tmp/new"; rmdir "$tmp"' EXIT
if ! LC_ALL=C crontab -l >"$tmp/old" 2>"$tmp/error"; then
 if ! grep -qi 'no crontab for' "$tmp/error"; then
  echo 'Unable to read crontab. Use cPanel Cron Jobs.';exit 1
 fi
fi
if ! grep -Fq "$root/monitor.mjs" "$tmp/old"; then
 cat "$tmp/old" >"$tmp/new"
 printf '\n%s\n' "$line" >>"$tmp/new"
 crontab "$tmp/new"
fi
crontab -l | grep -F "$root/monitor.mjs"
"$nodebin" "$root/monitor.mjs"
