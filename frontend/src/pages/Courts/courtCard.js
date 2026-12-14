// Logic thuần của thẻ sân (kế hoạch 80 đợt 3). Có test.

/**
 * Các việc trong menu "⋯" của thẻ sân, theo trạng thái. Trước đây sửa/xoá là hai emoji 16 px đứng sát nhau trên tiêu đề,
 * còn "Chuyển sang bảo trì" / "Ngưng khai thác" chiếm hẳn một hàng nút của mọi sân trống.
 * Xoá chỉ khi sân trống (như trước); luôn nằm cuối, tách bằng đường kẻ, màu đỏ.
 */
export function courtMenuItems(status) {
  const items = [{ key: 'edit', label: 'Sửa thông tin sân' }];
  if (status === 'open') {
    items.push({ key: 'maintenance', label: 'Chuyển sang bảo trì' });
    items.push({ key: 'inactive', label: 'Ngưng khai thác' });
    items.push({ key: 'delete', label: 'Xoá sân', danger: true, separated: true });
  }
  return items;
}

/** Số lượng đã chọn trong hộp "Thêm nước / cầu" → danh sách cần gửi, theo thứ tự hiện trên màn hình. */
export function extrasToAdd(quantities, extrasList) {
  return (extrasList || [])
    .map((e) => ({ extraId: e.id, name: e.name, quantity: Math.floor(Number(quantities?.[e.id]) || 0) }))
    .filter((x) => x.quantity > 0);
}

/** Câu báo sau khi gửi lần lượt: thành công hết, hoặc nói rõ món nào đã thêm, món nào chưa và vì sao. */
export function addExtrasSummary(results) {
  const ok = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  const list = (rs) => rs.map((r) => `${r.name} ×${r.quantity}`).join(', ');
  if (!failed.length) return { kind: 'ok', message: `Đã thêm ${list(ok)}.` };
  const why = failed.map((r) => `${r.name}: ${r.error || 'lỗi'}`).join('; ');
  if (!ok.length) return { kind: 'error', message: `Chưa thêm được gì. ${why}` };
  return { kind: 'partial', message: `Đã thêm ${list(ok)}. Chưa thêm: ${why}` };
}
