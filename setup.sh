#!/usr/bin/env bash
set +x
set -eu
umask 077
cd "$(dirname "$0")"
if [[ -e .env || -L .env ]]; then
  echo 'STOP: .env already exists. No changes.'
  exit 1
fi
if [[ ! -t 0 ]]; then echo 'Use an interactive terminal.'; exit 1; fi
IFS= read -r -p "HTTPS chat completions URL: " AI_CHAT_URL
IFS= read -r -p "Model ID: " AI_MODEL
export AI_CHAT_URL AI_MODEL
IFS= read -r -s -p 'AI API key (hidden): ' secret
echo
secret=${secret#$'\e[200~'}
secret=${secret%$'\e[201~'}
printf '%s' "$secret" | node setup.mjs
unset secret
