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
trap 'rm -f "$tmp/check" "$tmp/old" "$tmp/error" "$tmp/new"; rmdir "$tmp"' EXIT
export LC_ALL=C
read_jobs(){
 local rc=0
 crontab -l >"$1" 2>"$tmp/error" || rc=$?
 if [[ $rc != 0 ]] && ! grep -Eiq '^no crontab for [^ ]+$' "$tmp/error" "$1"; then
  echo 'Could not read cron. Use cPanel Cron Jobs.'; return 1
 fi
 # Some hosts return the empty-list notice on stdout.
 if grep -Eiq '^no crontab for [^ ]+$' "$1" && ! grep -Eivq '^(no crontab for [^ ]+|[[:space:]]*)$' "$1"; then
  : >"$1"
 fi
}
read_jobs "$tmp/old"
if ! grep -Fxq "$line" "$tmp/old"; then
 if grep -Ev '^[[:space:]]*#' "$tmp/old" | grep -Fq "$root/monitor.mjs"; then
  echo 'Existing monitor entry differs. Check cPanel Cron Jobs.'; exit 1
 fi
 # Preserve all old jobs and ensure the first line is valid even on an empty account.
 awk 'NF || seen {print; seen=1}' "$tmp/old" >"$tmp/new"
 printf '%s\n' "$line" >>"$tmp/new"
 read_jobs "$tmp/check"
 if ! cmp -s "$tmp/check" "$tmp/old"; then echo 'Cron changed, stopping.'; exit 1; fi
 if ! crontab "$tmp/new"; then echo 'Schedule rejected. Use cPanel Cron Jobs.';exit 1;fi
fi
crontab -l | grep -Fx "$line"
"$nodebin" "$root/monitor.mjs"
