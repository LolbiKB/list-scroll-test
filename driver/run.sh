#!/bin/bash
# run.sh <out folder> <simulator id> <.xctestrun> <name:buttons:test[:film]>...
# Each item launches the app, presses the buttons (a+b, or none), and keeps the app's own numbers from while the test moved
# the list. `film` records the screen as well, which slows a small Mac down.
set -eo pipefail
out=$1 sim=$2 products=$3; shift 3; n=0
for item in "$@"; do
  IFS=: read -r name buttons test film <<< "$item"; n=$((n + 1)); label=$n-$name-$test
  [ "$buttons" = none ] && buttons=
  recorder=
  [ -z "$film" ] || { xcrun simctl io "$sim" recordVideo --codec h264 --force "$out/$label.mov" 2> /dev/null & recorder=$!; sleep 2; }
  echo "== $label" | tee -a "$out/results.txt"
  TEST_RUNNER_PRESS=${buttons//+/,} xcodebuild test-without-building -xctestrun "$products" -destination "id=$sim" \
    -only-testing:"ScrollTests/ScrollTests/$test" -resultBundlePath "$out/$label.xcresult" > "$out/$label.log" 2>&1 \
    || { echo "TEST FAILED"; grep -m3 "error:" "$out/$label.log" || true; } | tee -a "$out/results.txt"
  grep '^SAW' "$out/$label.log" | tee -a "$out/results.txt" || true
  cp "$(xcrun simctl get_app_container "$sim" com.example.listscrolltest data)/Documents/ruler.csv" "$out/$label.csv" || echo "NO NUMBERS" | tee -a "$out/results.txt"
  [ -z "$recorder" ] || { kill -INT $recorder; wait $recorder || true; }
done
