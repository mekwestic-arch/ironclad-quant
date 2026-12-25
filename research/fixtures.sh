#!/bin/sh
# The three test days: a busy October day, the Australian Open, and an empty Christmas
cd "$(dirname "$0")/.." && N="node --max-old-space-size=6500"
OUT=/tmp/fx UNTIL=2026-10-13T00:00:00Z $N research/make.mjs >/dev/null && OUT=/tmp/fx $N research/fixture.mjs 2026-10-13T05:30:00Z atp_20261013 wta_20261013 | head -1
OUT=/tmp/fxa UNTIL=2026-01-20T00:00:00Z $N research/make.mjs >/dev/null && OUT=/tmp/fxa FIX=fixtures_ao $N research/fixture.mjs 2026-01-20T02:30:00Z atp_20260120 wta_20260120 | head -1
OUT=/home/claude/ten/study/out FIX=fixtures_off $N research/fixture.mjs 2026-12-25T06:00:00Z atp_20261225 wta_20261225 | head -1
