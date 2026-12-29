#!/bin/bash
set -eo pipefail
cd /api
# Skip the upstream cron and environment dump. The worker still runs
# Judge0's own Resque launcher, IsolateJob and isolate binary.
if [[ "$1" = workers ]]; then
  exec ./scripts/workers
fi
source ./scripts/load-config
mkdir -p tmp/pids
rm -f tmp/pids/server.pid
rails db:migrate
rails runner /api/qr-language.rb
exec rails server -b 0.0.0.0 -p 2358
