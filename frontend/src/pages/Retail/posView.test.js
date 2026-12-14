import { describe, expect, test } from 'vitest';
import { filterProducts, fold, stockBadge, stockMapFrom } from './posView';

const products = [
  { id: 1, name: 'Vợt Yonex Astrox 88D', categoryId: 1, variants: [{ id: 11, sku: 'YX-88D-4U', size: '4U', color: 'Đỏ' }, { id: 12, sku: 'YX-88D-3U', size: '3U', color: 'Xanh' }] },
  { id: 2, name: 'Áo thi đấu Lining', categoryId: 2, variants: [{ id: 21, sku: 'LN-AO-M', size: 'M', color: 'Trắng' }, { id: 22, sku: 'LN-AO-L', size: 'L', color: 'Đen' }] },
  { id: 3, name: 'Quấn cán', categoryId: 3, variants: [{ id: 31, sku: 'QC-01', size: null, color: null }] },
];

describe('tìm sản phẩm ở quầy (kế hoạch 80)', () => {
  test('bỏ dấu: "vot" khớp "Vợt", "ao" khớp "Áo", "quan can" khớp "Quấn cán"', () => {
    expect(fold('Vợt Đỏ')).toBe('vot do');
    expect(filterProducts(products, 'vot').map((p) => p.id)).toEqual([1]);
    expect(filterProducts(products, 'ao').map((p) => p.id)).toEqual([2]);
    expect(filterProducts(products, 'quan can').map((p) => p.id)).toEqual([3]);
  });

  test('khớp ở biến thể → chỉ giữ biến thể đó', () => {
    const r = filterProducts(products, 'lining den');
    expect(r).toHaveLength(1);
    expect(r[0].variants.map((v) => v.id)).toEqual([22]);
    expect(filterProducts(products, 'yx-88d-3u')[0].variants.map((v) => v.id)).toEqual([12]);
  });

  test('khớp tên → giữ đủ biến thể', () => {
    expect(filterProducts(products, 'astrox')[0].variants).toHaveLength(2);
  });

  test('đi cùng danh mục; ô tìm rỗng = cả danh mục; không khớp = rỗng', () => {
    expect(filterProducts(products, '', 2).map((p) => p.id)).toEqual([2]);
    expect(filterProducts(products, 'vot', 2)).toEqual([]);
    expect(filterProducts(products, '   ').length).toBe(3);
    expect(filterProducts(products, 'khong co gi')).toEqual([]);
  });
});

describe('nhãn tồn kho (kế hoạch 80)', () => {
  const map = stockMapFrom([
    { productVariantId: 11, quantity: 12, variant: { id: 11, lowStockThreshold: 5 } },
    { productVariantId: 12, quantity: 3, variant: { id: 12, lowStockThreshold: 5 } },
    { productVariantId: 21, quantity: 0, variant: { id: 21, lowStockThreshold: 5 } },
  ]);

  test('đủ hàng / sắp hết / hết hàng (khoá nút)', () => {
    expect(stockBadge(map, { id: 11 })).toEqual({ tone: 'ok', label: 'Còn 12', disabled: false });
    expect(stockBadge(map, { id: 12 })).toEqual({ tone: 'low', label: 'Còn 3', disabled: false });
    expect(stockBadge(map, { id: 21 })).toEqual({ tone: 'out', label: 'Hết hàng', disabled: true });
  });

  test('biến thể chưa có dòng tồn kho = 0 = hết hàng', () => {
    expect(stockBadge(map, { id: 99 }).disabled).toBe(true);
  });

  test('chưa đọc được tồn kho → không khoá, không hiện số (backend vẫn chặn khi thêm)', () => {
    expect(stockBadge(null, { id: 21 })).toEqual({ tone: 'unknown', label: '', disabled: false });
  });

  test('số âm (dữ liệu lệch) vẫn là hết hàng', () => {
    const m = stockMapFrom([{ productVariantId: 5, quantity: -2, variant: { lowStockThreshold: 5 } }]);
    expect(stockBadge(m, { id: 5 }).disabled).toBe(true);
  });
});
