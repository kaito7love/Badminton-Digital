#!/bin/sh
# Chờ DB → migrate (DB riêng của trợ lý: chỉ bộ đếm lượt) → chạy. Migrate lỗi thì container dừng.
set -e

node scripts/wait-for-db.js
echo "[assistant-entrypoint] Chạy migration..."
node node_modules/sequelize-cli/lib/sequelize db:migrate
echo "[assistant-entrypoint] Migration xong, khởi động service."

exec "$@"
