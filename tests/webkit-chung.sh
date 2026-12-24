#!/bin/bash
# Bật Locket giả và máy chủ thật của bản web ngay trên máy này, rồi mở app bằng WebKit để chạy hết luồng Chụp chung. Chạy từ thư mục gốc.
KHO=$(mktemp -d); (cd "$KHO" && npm init -y > /dev/null && npm i --no-audit --no-fund wrangler@4 > /dev/null 2>&1)
node tests/web-upstream.mjs 9401 > "$KHO/locket.log" 2>&1 & LOCKET=$!
WRANGLER_SEND_METRICS=false "$KHO/node_modules/.bin/wrangler" dev --port 8787 --ip 127.0.0.1 --persist-to "$KHO/state" \
  --var TEST_UPSTREAM:http://127.0.0.1:9401 --var TEST_LOCK_FILE:http://127.0.0.1:9401/_khoa --var TEST_KEYS:http://127.0.0.1:9401/_keys > "$KHO/web.log" 2>&1 & WEB=$!
for _ in $(seq 1 90); do curl -s -o /dev/null http://localhost:8787/web.json && break; sleep 1; done
swiftc tests/webkit-chung.swift -o "$KHO/chung" && "$KHO/chung" "${1:-$KHO/man-hinh.jpg}"; KQ=$?
[ $KQ -eq 0 ] || tail -15 "$KHO/web.log"
kill $WEB $LOCKET 2>/dev/null
exit $KQ
