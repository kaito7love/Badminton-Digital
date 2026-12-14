// Logic thuần của quầy bán lẻ (kế hoạch 80 đợt 3): tìm sản phẩm và nhãn tồn kho. Có test, không đụng API.

// Bỏ dấu tiếng Việt để "vot" khớp "Vợt", "ao" khớp "Áo".
export const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

/**
 * Lọc theo danh mục rồi theo chữ tìm. Khớp tên sản phẩm, SKU, cỡ, màu của biến thể (chứa, không dấu, mọi từ đều phải có).
 * Sản phẩm khớp tên → giữ mọi biến thể; chỉ khớp ở biến thể → chỉ giữ các biến thể đó.
 */
export function filterProducts(products, query, categoryId = 'all') {
  const inCategory = categoryId === 'all' ? products : products.filter((p) => String(p.categoryId) === String(categoryId));
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return inCategory;
  const hit = (hay) => words.every((w) => hay.includes(w));
  const result = [];
  for (const p of inCategory) {
    const name = fold(p.name);
    const variants = p.variants || [];
    const variantText = (v) => `${name} ${fold(v.sku)} ${fold(v.size)} ${fold(v.color)}`;
    if (hit(`${name} ${variants.map(variantText).join(' ')}`)) {
      const only = variants.filter((v) => hit(variantText(v)));
      result.push(hit(name) || only.length === 0 ? p : { ...p, variants: only });
    }
  }
  return result;
}

// Dòng tồn kho của chi nhánh → Map(variantId → { qty, threshold }). Biến thể chưa có dòng = 0 (backend cũng coi như 0).
export function stockMapFrom(rows) {
  const map = new Map();
  for (const r of rows || []) {
    const id = Number(r.productVariantId ?? r.variant?.id);
    if (!id) continue;
    map.set(id, { qty: Number(r.quantity) || 0, threshold: Number(r.variant?.lowStockThreshold ?? 5) });
  }
  return map;
}

/**
 * Nhãn tồn kho trên nút biến thể. `stockMap` null = chưa đọc được tồn kho → không khoá nút (backend vẫn chặn khi thêm),
 * chỉ không hiện số.
 */
export function stockBadge(stockMap, variant) {
  if (!stockMap) return { tone: 'unknown', label: '', disabled: false };
  const s = stockMap.get(Number(variant.id));
  const qty = s ? s.qty : 0;
  const threshold = s ? s.threshold : Number(variant.lowStockThreshold ?? 5);
  if (qty <= 0) return { tone: 'out', label: 'Hết hàng', disabled: true };
  if (qty <= threshold) return { tone: 'low', label: `Còn ${qty}`, disabled: false };
  return { tone: 'ok', label: `Còn ${qty}`, disabled: false };
}
