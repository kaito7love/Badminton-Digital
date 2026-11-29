#!/usr/bin/env bash
# M4 bổ sung: một cặp lượt ĐẢO thứ tự (SAU chạy trước, TRƯỚC chạy sau) để tách nhiễu do thứ tự. Cùng điều kiện với m4-k6-b2.sh.
OUT="${1:?cần thư mục}"
K6_DIR="$(cd "$(dirname "$0")/../../../.." && pwd)/k6"
for side in after before; do
  port=5073; [ "$side" = after ] && port=5072
  echo "== $(date +%H:%M:%S) dao-thu-tu $side (:$port)"
  k6 run --quiet --summary-export "$OUT/${side}-4.json" --env BASE_URL="http://localhost:${port}/api/v1" "$K6_DIR/load_test.js" > "$OUT/${side}-4.txt" 2>&1
  echo "   exit=$?"
done
echo "== xong $(date +%H:%M:%S)"
