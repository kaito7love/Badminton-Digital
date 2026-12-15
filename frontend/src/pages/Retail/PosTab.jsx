import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { inventoryService, productCategoryService, productService, publicService, salesOrderService } from '../../services/apiServices';
import { useAuth } from '../../contexts/AuthContext';
import { useBranch } from '../../contexts/BranchContext';
import { roleOf } from '../../utils/roles';
import { toast } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirmDialog';
import { formatMoney } from '../../utils/displayLabels';
import { CloseIcon, SearchIcon, TrashIcon } from '../../components/icons';
import { filterProducts, stockBadge, stockMapFrom } from './posView';

import { AdminPageSkeleton } from '../../components/skeleton/Skeleton';
const BADGE_CLASS = {
  ok: 'text-slate-500 dark:text-slate-400',
  low: 'font-semibold text-amber-700 dark:text-amber-300',
  out: 'font-semibold text-rose-700 dark:text-rose-300',
  unknown: '',
};

const errorMessageOf = (err, fallback) =>
  err.response?.data?.errors?.[0]?.message || err.response?.data?.message || fallback;

export default function PosTab() {
  const { user } = useAuth();
  const { selectedBranchId } = useBranch() || {};
  const isEmployee = roleOf(user) === 'employee';

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [filterCategoryId, setFilterCategoryId] = useState('all');
  const [loading, setLoading] = useState(true);
  // Kế hoạch 80: tìm sản phẩm + tồn kho của chi nhánh trên từng nút. `stockMap` null = chưa đọc được (không khoá nút).
  const [query, setQuery] = useState('');
  const [stockMap, setStockMap] = useState(null);
  const searchRef = useRef(null);

  const [order, setOrder] = useState(null);
  const [busyVariantId, setBusyVariantId] = useState(null);

  // Đơn đang mở sống ngoài component (FE-02): đổi sang tab "Kho bán lẻ" là
  // PosTab bị unmount — trước đây giỏ mất trong khi hàng đã quét vẫn bị trừ kho.
  // Lưu id đơn theo chi nhánh trong sessionStorage (mỗi tab trình duyệt một giỏ).
  const branchKey = selectedBranchId || user?.employee?.branchId || 'default';
  const storageKey = `pos_open_order:${branchKey}`;
  const orderRef = useRef(null);
  const orderPromiseRef = useRef(null);

  const applyOrder = (next) => {
    orderRef.current = next;
    setOrder(next);
    try {
      if (next && next.status === 'open') sessionStorage.setItem(storageKey, String(next.id));
      else sessionStorage.removeItem(storageKey);
    } catch { /* sessionStorage bị chặn — giỏ vẫn chạy, chỉ không nhớ qua F5 */ }
  };

  // Mở lại tab/F5/đổi chi nhánh: nạp lại đơn đang mở của chi nhánh này nếu còn.
  useEffect(() => {
    orderRef.current = null;
    setOrder(null);
    let storedId = null;
    try { storedId = sessionStorage.getItem(storageKey); } catch { /* bỏ qua */ }
    if (!storedId) return;
    let cancelled = false;
    salesOrderService.getById(storedId)
      .then((res) => {
        if (cancelled) return;
        const saved = res.data?.data;
        if (saved?.status === 'open') applyOrder(saved);
        else sessionStorage.removeItem(storageKey);
      })
      .catch(() => { if (!cancelled) sessionStorage.removeItem(storageKey); });
    return () => { cancelled = true; };
  }, [storageKey]);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  // Chuyển khoản chỉ bật khi backend đã cấu hình tài khoản nhận tiền + webhook.
  // Chưa biết thì coi như tắt — không bao giờ để thu ngân phát một mã QR hỏng.
  const [transferEnabled, setTransferEnabled] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [discountReason, setDiscountReason] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [checkoutResult, setCheckoutResult] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [voucherInput, setVoucherInput] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState(null);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const [catRes, prodRes] = await Promise.all([
          productCategoryService.getAll(),
          productService.getAll({ isActive: true }),
        ]);
        setCategories(catRes.data?.data || []);
        setProducts(prodRes.data?.data || []);
      } catch (err) {
        // Danh mục có thể trống — không chặn trang.
      }
      setLoading(false);
    };
    init();
  }, []);

  // Tồn kho bán lẻ của chi nhánh (API có sẵn, nhân viên được đọc), đọc theo trang 100 dòng. Thêm vào giỏ là trừ kho ngay
  // ở server, nên đọc lại sau mỗi lần thêm / bỏ / huỷ giỏ / thanh toán.
  const loadStock = useCallback(async () => {
    try {
      const rows = [];
      for (let page = 1; page <= 20; page += 1) {
        const res = await inventoryService.getProductStockLevels({ page, limit: 100 });
        rows.push(...(res.data?.data || []));
        const totalPages = res.data?.meta?.totalPages || 1;
        if (page >= totalPages) break;
      }
      setStockMap(stockMapFrom(rows));
    } catch {
      setStockMap(null);
    }
  }, []);
  useEffect(() => {
    loadStock();
  }, [loadStock, selectedBranchId]);

  // Phím "/" đưa con trỏ vào ô tìm (trừ khi đang gõ ở ô khác).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const branchId = Number(selectedBranchId || user?.employee?.branchId);
    publicService.getBranches()
      .then((res) => {
        const branches = res.data?.data || [];
        const current = branches.find((b) => b.id === branchId) || branches[0];
        setTransferEnabled(Boolean(current?.transferEnabled));
      })
      .catch(() => setTransferEnabled(false));
  }, [selectedBranchId, user?.employee?.branchId]);

  useEffect(() => {
    if (!transferEnabled && paymentMethod === 'transfer') setPaymentMethod('cash');
  }, [transferEnabled, paymentMethod]);

  // Bấm nhanh hai sản phẩm khi chưa có đơn từng tạo HAI đơn (FE-02): mọi lần
  // gọi trong lúc đang tạo dùng chung đúng một promise.
  const ensureOrder = () => {
    if (orderRef.current) return Promise.resolve(orderRef.current);
    if (!orderPromiseRef.current) {
      orderPromiseRef.current = salesOrderService.create({})
        .then((res) => {
          applyOrder(res.data.data);
          return res.data.data;
        })
        .finally(() => { orderPromiseRef.current = null; });
    }
    return orderPromiseRef.current;
  };

  const addToCart = async (variantId) => {
    setBusyVariantId(variantId);
    try {
      const currentOrder = await ensureOrder();
      const res = await salesOrderService.addLine(currentOrder.id, { variantId, quantity: 1 });
      applyOrder(res.data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thêm được sản phẩm vào giỏ');
    } finally {
      setBusyVariantId(null);
      loadStock();
    }
  };

  const removeLine = async (lineId) => {
    try {
      const res = await salesOrderService.removeLine(order.id, lineId);
      applyOrder(res.data.data);
      loadStock();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi xoá dòng sản phẩm');
    }
  };

  // Một request huỷ cả đơn — backend hoàn kho mọi dòng và đóng đơn, không để
  // lại đơn rỗng `open` như cách xoá từng dòng trước đây.
  const clearCart = async () => {
    if (!order) return;
    if (order.lines.length && !(await confirmDialog({ title: 'Huỷ giỏ hàng', message: 'Huỷ toàn bộ giỏ hàng hiện tại? Tồn kho sẽ được hoàn lại.', confirmText: 'Huỷ giỏ', cancelText: 'Giữ lại', danger: true }))) return;
    try {
      await salesOrderService.cancel(order.id);
      applyOrder(null);
      loadStock();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi huỷ giỏ hàng');
    }
  };

  const cartTotal = (order?.lines || []).reduce((sum, l) => sum + Number(l.lineTotal), 0);
  const voucherDiscount = Number(order?.voucherDiscountAmount) || 0;
  const hasManualDiscount = Number(discountAmount) > 0;
  const grandTotal = Math.max(0, cartTotal - (Number(discountAmount) || 0) - voucherDiscount);

  const applyVoucher = async () => {
    const code = voucherInput.trim();
    if (!code) return;
    setVoucherBusy(true);
    setVoucherError(null);
    try {
      const currentOrder = await ensureOrder();
      const res = await salesOrderService.applyVoucher(currentOrder.id, code);
      applyOrder(res.data.data);
    } catch (err) {
      setVoucherError(errorMessageOf(err, 'Mã giảm giá không hợp lệ'));
    } finally {
      setVoucherBusy(false);
    }
  };

  const removeVoucher = async () => {
    if (!order) return;
    setVoucherBusy(true);
    try {
      const res = await salesOrderService.applyVoucher(order.id, null);
      applyOrder(res.data.data);
      setVoucherInput('');
      setVoucherError(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi gỡ mã giảm giá');
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleCheckout = async () => {
    if (!order || !order.lines.length) return;
    if (hasManualDiscount && !discountReason.trim()) {
      setCheckoutError('Nhập lý do giảm giá trước khi thanh toán.');
      return;
    }
    setCheckingOut(true);
    setCheckoutError(null);
    try {
      const res = await salesOrderService.checkout(order.id, {
        paymentMethod,
        discountAmount: Number(discountAmount) || 0,
        discountReason: hasManualDiscount ? discountReason.trim() : undefined,
      });
      setCheckoutResult(res.data.data);
      applyOrder(null);
      loadStock();
      setDiscountAmount(0);
      setDiscountReason('');
      setPaymentMethod('cash');
      setVoucherInput('');
      setVoucherError(null);
    } catch (err) {
      // Nguyên văn thông báo của server — với nhân viên giảm vượt trần, câu đó nói rõ mức trần.
      setCheckoutError(errorMessageOf(err, 'Lỗi thanh toán'));
    } finally {
      setCheckingOut(false);
    }
  };

  // Đọc lại trạng thái thanh toán của đơn transfer đang chờ — webhook ngân
  // hàng (POST /payments/webhook) cập nhật payment.status ở phía server,
  // trang này chỉ chủ động hỏi lại khi thu ngân bấm "Kiểm tra", không tự
  // polling (đơn giản, đủ dùng khi nhân viên đứng quầy theo dõi trực tiếp).
  const handleCheckPaymentStatus = async () => {
    if (!checkoutResult?.salesOrderId) return;
    setCheckingStatus(true);
    try {
      const res = await salesOrderService.getById(checkoutResult.salesOrderId);
      const paymentStatus = res.data?.data?.invoice?.payment?.status;
      if (paymentStatus) {
        setCheckoutResult((prev) => (prev ? { ...prev, paymentStatus } : prev));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không kiểm tra được trạng thái thanh toán');
    } finally {
      setCheckingStatus(false);
    }
  };

  const visibleProducts = useMemo(() => filterProducts(products, query, filterCategoryId), [products, query, filterCategoryId]);

  if (loading) return <AdminPageSkeleton variant="pos" label="Đang tải quầy bán hàng…" header={false} />;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Product picker */}
      <div className="lg:col-span-2 space-y-4">
        <div className="relative">
          <label htmlFor="pos-search" className="sr-only">Tìm sản phẩm</label>
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            id="pos-search"
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            placeholder="Tìm tên, mã SKU, cỡ, màu…  (phím /)"
            autoComplete="off"
            className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-12 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(''); searchRef.current?.focus(); }}
              aria-label="Xoá ô tìm"
              className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="hide-scrollbar flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => setFilterCategoryId('all')}
            aria-pressed={filterCategoryId === 'all'} className={`min-h-[40px] whitespace-nowrap rounded-full px-4 text-sm font-semibold transition ${filterCategoryId === 'all' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300'}`}>
            Tất cả
          </button>
          {categories.map((c) => (
            <button key={c.id} onClick={() => setFilterCategoryId(c.id)}
              aria-pressed={String(filterCategoryId) === String(c.id)} className={`min-h-[40px] whitespace-nowrap rounded-full px-4 text-sm font-semibold transition ${String(filterCategoryId) === String(c.id) ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300'}`}>
              {c.name}
            </button>
          ))}
        </div>

        {visibleProducts.length === 0 ? (
          <div className="text-center text-slate-500 dark:text-slate-400 py-8 rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90">
            {query.trim() ? (
              <>
                <p>Không có sản phẩm nào khớp “{query.trim()}”.</p>
                <button type="button" onClick={() => setQuery('')} className="mt-3 min-h-[44px] rounded-xl px-4 text-sm font-semibold text-emerald-700 underline underline-offset-2 dark:text-emerald-400">
                  Xoá ô tìm
                </button>
              </>
            ) : (
              <p>Chưa có sản phẩm nào — thêm ở tab "Danh mục".</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visibleProducts.map((p) => (
              <div key={p.id} className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-4 space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}</p>
                <div className="space-y-1.5">
                  {(p.variants || []).map((v) => {
                    const badge = stockBadge(stockMap, v);
                    const busy = busyVariantId === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => addToCart(v.id)}
                        disabled={busy || badge.disabled}
                        aria-label={`Thêm ${p.name}${v.size || v.color ? ` (${[v.size, v.color].filter(Boolean).join(' / ')})` : ''}, ${formatMoney(v.listPrice)}${badge.label ? `, ${badge.label.toLowerCase()}` : ''}`}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-1.5 text-left text-sm transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-slate-50 dark:bg-slate-950/60 dark:hover:bg-emerald-500/10 dark:disabled:hover:bg-slate-950/60"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-slate-800 dark:text-slate-200">
                            {[v.size, v.color].filter(Boolean).join(' / ') || 'Mặc định'}
                          </span>
                          <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                            {v.sku}
                            {badge.label && <span className={`ml-2 font-sans ${BADGE_CLASS[badge.tone]}`}>· {badge.label}</span>}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{formatMoney(v.listPrice)}</span>
                          {!badge.disabled && (
                            <span className="rounded-lg bg-emerald-500 px-2 py-1 text-xs font-bold text-slate-950">{busy ? '…' : 'Thêm'}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cart */}
      <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6 shadow-xl shadow-slate-200/40 dark:shadow-slate-950/20 space-y-4 h-fit sticky top-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Giỏ hàng</h3>
          {order && order.lines.length > 0 && (
            <button onClick={clearCart} className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline">Huỷ giỏ</button>
          )}
        </div>

        {!order || order.lines.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">Chưa có sản phẩm nào. Bấm vào sản phẩm bên trái để thêm.</p>
        ) : (
          <div className="space-y-2">
            {order.lines.map((line) => (
              <div key={line.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">{line.variant?.product?.name || line.variant?.sku}</p>
                  <p className="text-slate-400 dark:text-slate-500">{line.quantity} × {formatMoney(line.unitPrice)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{formatMoney(line.lineTotal)}</span>
                  <button type="button" onClick={() => removeLine(line.id)} aria-label={`Bỏ ${line.variant?.product?.name || line.variant?.sku || 'dòng này'} khỏi giỏ`} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"><TrashIcon className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Mã giảm giá</label>
            {order?.voucherCode ? (
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">{order.voucherCode} (-{formatMoney(voucherDiscount)})</span>
                <button onClick={removeVoucher} disabled={voucherBusy} className="text-rose-600 dark:text-rose-400 hover:text-rose-800 disabled:opacity-50">Gỡ ✕</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input value={voucherInput} onChange={(e) => setVoucherInput(e.target.value)}
                  placeholder="Nhập mã"
                  className="flex-1 rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-3 py-2 text-sm uppercase focus:border-emerald-500 focus:outline-none" />
                <button onClick={applyVoucher} disabled={voucherBusy || !voucherInput.trim() || !order?.lines?.length}
                  className="shrink-0 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 text-xs font-semibold text-white dark:text-slate-900 disabled:opacity-50">
                  {voucherBusy ? '...' : 'Áp dụng'}
                </button>
              </div>
            )}
            {voucherError && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{voucherError}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor="pos-discount" className="block text-xs font-medium text-slate-500 dark:text-slate-400">Giảm giá thêm (đ)</label>
            <input id="pos-discount" type="number" min={0} value={discountAmount}
              onChange={(e) => { setDiscountAmount(e.target.value); setCheckoutError(null); }}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
            {hasManualDiscount && (
              <input aria-label="Lý do giảm giá" value={discountReason} maxLength={200}
                onChange={(e) => { setDiscountReason(e.target.value); setCheckoutError(null); }}
                placeholder="Lý do giảm giá (bắt buộc)"
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
            )}
            {isEmployee && hasManualDiscount && (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Nhân viên chỉ được giảm tay trong mức quản lý cho phép. Vượt mức thì nhờ quản lý chi nhánh thanh toán giúp.
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Phương thức thanh toán</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none">
              <option value="cash">Tiền mặt</option>
              {transferEnabled && <option value="transfer">Chuyển khoản</option>}
            </select>
          </div>

          <div className="flex items-center justify-between text-sm pt-2">
            <span className="text-slate-500 dark:text-slate-400">Tổng cộng</span>
            <span className="text-xl font-bold text-slate-900 dark:text-slate-100">{formatMoney(grandTotal)}</span>
          </div>

          {checkoutError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{checkoutError}</p>
          )}

          <button
            onClick={handleCheckout}
            disabled={!order || !order.lines.length || checkingOut}
            className="w-full rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition"
          >
            {checkingOut ? 'Đang thanh toán…' : `Thanh toán ${formatMoney(grandTotal)}`}
          </button>
        </div>
      </div>

      {checkoutResult && checkoutResult.paymentMethod === 'transfer' && checkoutResult.paymentStatus !== 'paid' && (
        <div className="lg:col-span-3 rounded-3xl border border-amber-500/30 bg-amber-500/10 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">⏳ Chờ khách chuyển khoản — Hoá đơn {checkoutResult.invoiceNo}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Số tiền cần chuyển: {formatMoney(checkoutResult.totalAmount)}
                {checkoutResult.voucherCode && ` (đã áp mã ${checkoutResult.voucherCode} -${formatMoney(checkoutResult.voucherDiscountAmount)})`}
              </p>
            </div>
            <button onClick={() => setCheckoutResult(null)} className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline">Đóng</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-5">
            {checkoutResult.qrCodeUrl && (
              <img src={checkoutResult.qrCodeUrl} alt="Mã QR chuyển khoản" className="h-40 w-40 shrink-0 rounded-xl border border-slate-200 bg-white p-2" />
            )}
            <div className="flex flex-col gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Đưa mã cho khách quét bằng app ngân hàng. Hệ thống tự nhận tiền qua webhook ngân hàng.</p>
              <button
                onClick={handleCheckPaymentStatus}
                disabled={checkingStatus}
                className="self-start rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                {checkingStatus ? 'Đang kiểm tra...' : 'Kiểm tra đã thanh toán chưa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutResult && (checkoutResult.paymentMethod !== 'transfer' || checkoutResult.paymentStatus === 'paid') && (
        <div className="lg:col-span-3 rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">✅ Thanh toán thành công — Hoá đơn {checkoutResult.invoiceNo}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Tổng tiền: {formatMoney(checkoutResult.totalAmount)}
              {checkoutResult.voucherCode && ` (đã áp mã ${checkoutResult.voucherCode} -${formatMoney(checkoutResult.voucherDiscountAmount)})`}
            </p>
          </div>
          <button onClick={() => setCheckoutResult(null)} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline">Đóng</button>
        </div>
      )}
    </div>
  );
}
