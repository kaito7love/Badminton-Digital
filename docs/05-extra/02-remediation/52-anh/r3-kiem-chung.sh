#!/usr/bin/env bash
# Kiểm chứng B2 (nhiều thiết bị) bằng curl. Chạy lại ĐÚNG 4 bước đã dùng ở 49-anh/r3-dang-nhap-2-thiet-bi.txt, rồi thêm các bước mới.
# Dùng: BASE=http://localhost:5072/api/v1 bash r3-kiem-chung.sh   (backend đã migrate + seed; tài khoản demo khách 0903333333)
BASE=${BASE:-http://localhost:5072/api/v1}
J='Content-Type: application/json'
field() { node -pe "const d=JSON.parse(require('fs').readFileSync(0));(d.data||{})['$1']||''"; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

echo "# R3 sau khi sửa (B2): $(date '+%Y-%m-%d %H:%M:%S')  base=$BASE"
echo; echo "## 1. Thiết bị A đăng nhập (khách 0903333333)"
A=$(curl -s -X POST $BASE/auth/login -H "$J" -A "Thiet-bi-A (laptop)" -d '{"identifier":"0903333333","password":"Customer@123"}')
AT=$(echo "$A" | field accessToken); AR=$(echo "$A" | field refreshToken)
echo "access token: ${AT:0:20}…  refresh token: ${AR:0:20}…"
echo; echo "## 2. Thiết bị B đăng nhập cùng tài khoản"
B=$(curl -s -X POST $BASE/auth/login -H "$J" -A "Thiet-bi-B (dien thoai)" -d '{"identifier":"0903333333","password":"Customer@123"}')
BT=$(echo "$B" | field accessToken); BR=$(echo "$B" | field refreshToken)
echo "access token: ${BT:0:20}…  refresh token: ${BR:0:20}…"
echo; echo "## 3. A gọi /auth/me bằng access token của mình  -> HTTP $(code $BASE/auth/me -H "Authorization: Bearer $AT")"
echo; echo "## 4. A làm mới phiên bằng refresh token của mình (trước khi sửa: 401)"
R=$(curl -s -w "\nHTTP %{http_code}" -X POST $BASE/auth/refresh-token -H "$J" -d "{\"refreshToken\":\"$AR\"}")
echo "$R" | tail -1; AR2=$(echo "$R" | head -1 | field refreshToken); echo "refresh token mới: ${AR2:0:20}…"
echo; echo "## 5. B làm mới phiên bằng refresh token của mình  -> HTTP $(code -X POST $BASE/auth/refresh-token -H "$J" -d "{\"refreshToken\":\"$BR\"}")"
echo; echo "## 6. A đăng xuất"
echo "logout A -> HTTP $(code -X POST $BASE/auth/logout -H "Authorization: Bearer $AT")"
echo "A /auth/me bằng access token cũ -> HTTP $(code $BASE/auth/me -H "Authorization: Bearer $AT")   (mong đợi 401)"
echo "A refresh bằng token mới nhất -> HTTP $(code -X POST $BASE/auth/refresh-token -H "$J" -d "{\"refreshToken\":\"$AR2\"}")   (mong đợi 401)"
echo "B /auth/me vẫn dùng được -> HTTP $(code $BASE/auth/me -H "Authorization: Bearer $BT")   (mong đợi 200)"
echo "B refresh vẫn dùng được -> HTTP $(code -X POST $BASE/auth/refresh-token -H "$J" -d "{\"refreshToken\":\"$BR\"}")   (mong đợi 200)"
