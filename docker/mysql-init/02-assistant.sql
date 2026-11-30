-- Database thứ ba cho assistant-service (kế hoạch 77): chỉ bộ đếm lượt. Như 01-competition.sql, chỉ chạy khi volume TRỐNG;
-- máy đã có volume thì tạo tay một lần (docs/DeploymentGuide.md).
CREATE DATABASE IF NOT EXISTS assistant_service CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON assistant_service.* TO 'bp_user'@'%';
FLUSH PRIVILEGES;
