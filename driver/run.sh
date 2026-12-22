#!/bin/bash
# run.sh <out folder> <simulator id> <.xctestrun> <name:buttons:test>...
# Each item launches the app, presses the buttons (a+b, or none), and records the screen while the test moves the list.
set -eo pipefail
out=$1 sim=$2 products=$3; shift 3; n=0
for item in "$@"; do
  IFS=: read -r name buttons test <<< "$item"; n=$((n + 1)); label=$n-$name-$test
  [ "$buttons" = none ] && buttons=
  xcrun simctl io "$sim" recordVideo --codec h264 --force "$out/$label.mov" 2> /dev/null & recorder=$!
  sleep 2
  echo "== $label" | tee -a "$out/results.txt"
  TEST_RUNNER_PRESS=${buttons//+/,} xcodebuild test-without-building -xctestrun "$products" -destination "id=$sim" \
    -only-testing:"ScrollTests/ScrollTests/$test" -resultBundlePath "$out/$label.xcresult" > "$out/$label.log" 2>&1 \
    || { echo "TEST FAILED"; grep -m3 "error:" "$out/$label.log" || true; } | tee -a "$out/results.txt"
  grep '^SAW' "$out/$label.log" | tee -a "$out/results.txt" || true
  kill -INT $recorder; wait $recorder || true
done
