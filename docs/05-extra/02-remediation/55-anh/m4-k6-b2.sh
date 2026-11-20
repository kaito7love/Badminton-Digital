#!/usr/bin/env bash
# M4 (kế hoạch 55): so k6 load_test TRƯỚC và SAU B2 — cùng máy, cùng DB, cùng kịch bản, xen kẽ để trừ trôi nhiễu.
# Cần sẵn hai backend: TRƯỚC = mã 7155758 (backup trước giai đoạn B) ở :5073, SAU = mã d9bafeb (chỉ thêm B2) ở :5072,
# cả hai NODE_ENV=production, DB_NAME=bd_k6_46 (đã migrate bản B2; mã cũ bỏ qua bảng user_sessions).
# Dùng: bash m4-k6-b2.sh <thư-mục-ghi-kết-quả>
# Lượt 1 của mỗi bên là lượt làm ấm, BỎ khi đọc số (kinh nghiệm ở báo cáo 46); lượt 2 và 3 là lượt đo.
OUT="${1:?cần thư mục ghi kết quả}"
mkdir -p "$OUT"
K6_DIR="$(cd "$(dirname "$0")/../../../.." && pwd)/k6"
cpu() { powershell.exe -NoProfile -Command "[math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 2 -MaxSamples 3 | ForEach-Object { \$_.CounterSamples.CookedValue } | Measure-Object -Average).Average,1)" | tr -d '\r'; }
for round in 1 2 3; do
  for side in before after; do
    port=5073; [ "$side" = after ] && port=5072
    echo "== $(date +%H:%M:%S) round $round $side (:$port) cpu_nen=$(cpu)%"
    k6 run --quiet --summary-export "$OUT/${side}-${round}.json" --env BASE_URL="http://localhost:${port}/api/v1" "$K6_DIR/load_test.js" > "$OUT/${side}-${round}.txt" 2>&1
    echo "   exit=$?"
  done
done
echo "== xong $(date +%H:%M:%S)"
