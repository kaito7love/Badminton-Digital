// Phép tính của hộp "Đóng sân & tính tiền" (kế hoạch 79 đợt 4). Hàm thuần, có Vitest.
// Số tiền thật vẫn do server chốt; các hàm này chỉ để thu ngân đọc trước khi bấm.

/** Giống hệt `resolveManualDiscount` của backend (utils/discountPolicy.js): % kẹp 100, không vượt số gốc, làm tròn đồng. */
export function resolveDiscount({ base, amount, percent = false }) {
  const b = Math.max(0, Number(base) || 0);
  const input = Math.max(0, Number(amount) || 0);
  const raw = percent ? (b * Math.min(input, 100)) / 100 : input;
  return Math.round(Math.min(raw, b));
}

/** Tiền thối: null khi chưa nhập; âm nghĩa là khách đưa thiếu. */
export function cashChange(total, given) {
  if (given === '' || given == null) return null;
  const g = Number(given);
  if (!Number.isFinite(g)) return null;
  return Math.round(g) - Math.round(Number(total) || 0);
}

const NOTES = [50000, 100000, 200000, 500000];

/**
 * Nút "khách đưa" nhanh: đúng số, rồi các mức làm tròn lên theo tờ 50k/100k/200k/500k (bỏ trùng), tối đa 4 nút.
 * Vd 135.000 → [135.000, 150.000, 200.000, 500.000].
 */
export function quickCash(total) {
  const t = Math.max(0, Math.round(Number(total) || 0));
  const out = [t];
  for (const note of NOTES) {
    const up = Math.ceil(t / note) * note;
    if (up > t && !out.includes(up)) out.push(up);
  }
  return out.slice(0, 4);
}
