#!/bin/sh
# Der volle Test, vier Teile gleichzeitig (oder: PAR=2 sh tests/alle.sh). Nur einzelne Teile: sh tests/alle.sh 2 6 mp
# Protokolle in $LOG, sonst in einem neuen Ordner unter /tmp.
cd "$(dirname "$0")/.." || exit 1
LOG="${LOG:-$(mktemp -d)}"; export LOG; mkdir -p "$LOG"
[ $# -gt 0 ] || set -- mp 3 2 7 1 8 4 5 6
printf '%s\n' "$@" | xargs -P "${PAR:-4}" -I{} sh -c 'KK_MP_TEST=0 KK_PART={} node tests/smoke.cjs > "$LOG/teil-{}.log" 2>&1 && echo "Teil {}: grün" || echo "Teil {}: ROT"' | tee "$LOG/ergebnis.txt"
grep -h FAIL "$LOG"/teil-*.log
echo "$(cat "$LOG"/teil-*.log | grep -c '^  ok') Prüfungen in Ordnung, Protokolle: $LOG"
! grep -q ROT "$LOG/ergebnis.txt"
