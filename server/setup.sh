#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cf(){ npx --yes wrangler@4 "$@"; }
cf login
cf whoami
echo "Check that this is your Workers Free account. No upgrade or domain is required."
read -r -p "Type FREE to continue on that account: " plan
[[ "$plan" = FREE ]] || exit 1
if [[ ! -f wrangler.local.toml ]]; then
  echo 'Choose a new Worker name if biliskip-cache already exists in your account.'
  read -r -p 'New Worker name [biliskip-cache]: ' name
  name=${name:-biliskip-cache}
  [[ "$name" =~ ^[a-z][a-z0-9-]{2,50}$ ]] || exit 1
  (cd .. && cf d1 create "$name") || echo 'If creation failed, continue only with an existing dedicated BiliSkip database.'
  read -r -p 'Paste the dedicated D1 database_id (UUID): ' id
  [[ "$id" =~ ^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$ ]] || exit 1
  sed -e "s/REPLACE_WITH_D1_ID/$id/" -e "s/biliskip-cache/$name/g" wrangler.toml > wrangler.local.toml
fi
cf d1 execute DB --remote --file=schema.sql --config wrangler.local.toml
cf deploy --config wrangler.local.toml
echo 'Check /health on your workers.dev URL, then enter the origin without /health in BiliSkip.'
