// Tên hiển thị của một nhân viên trong danh sách /employees. API trả tên ở `user.fullName` (bảng users), không phải
// trên chính bản ghi employee — đọc `employee.fullName` là ra "undefined" (kế hoạch 67). Giữ các dạng cũ để không vỡ
// nếu một chỗ khác truyền vào bản ghi đã làm phẳng.
export function employeeName(emp) {
  if (!emp) return 'N/A';
  return emp.user?.fullName || emp.user?.full_name || emp.fullName || emp.full_name || emp.name || 'N/A';
}
