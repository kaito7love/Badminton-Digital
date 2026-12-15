// Tab của trang Nhân viên (kế hoạch 80): "Đang làm" là mặc định, "Đã nghỉ" là nhân viên đã cho nghỉ việc (xoá mềm).
// Lưu trên URL (?xem=da-nghi) để tải lại trang hay gửi link vẫn mở đúng tab.

export const EMPLOYEE_VIEWS = [
  { key: 'active', label: 'Đang làm', param: null },
  { key: 'retired', label: 'Đã nghỉ', param: 'da-nghi' },
];

/** Tab đang mở theo `?xem=`; giá trị lạ thì về "Đang làm". */
export const employeeViewFrom = (searchParams) => {
  const raw = searchParams?.get?.('xem');
  return EMPLOYEE_VIEWS.find((v) => v.param && v.param === raw)?.key || 'active';
};

/** Tham số URL mới khi chuyển sang tab `key`, giữ nguyên các tham số khác. */
export const employeeViewParams = (searchParams, key) => {
  const next = new URLSearchParams(searchParams);
  const param = EMPLOYEE_VIEWS.find((v) => v.key === key)?.param;
  if (param) next.set('xem', param);
  else next.delete('xem');
  return next;
};
