import React, { useState, useEffect, useRef } from 'react';
import { Modal, Badge, BUTTON_CLASS } from '../../components/UIComponents';
import { courtService, sessionService, accessoryService, paymentService, publicService } from '../../services/apiServices';
import { useAuth } from '../../contexts/AuthContext';
import { resolveDiscount, cashChange, quickCash } from './checkoutMath';
import { connectRealtimeStream } from '../../services/realtimeClient';
import { useBranch } from '../../contexts/BranchContext';
import { toast } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirmDialog';
import QuantityStepper from '../../components/QuantityStepper';
import CourtActionsMenu from './components/CourtActionsMenu';
import { addExtrasSummary, extrasToAdd } from './courtCard';
import { PlusIcon } from '../../components/icons';

import { formatMoney } from '../../utils/displayLabels';
import { AdminPageSkeleton, Bone, SkeletonRegion } from '../../components/skeleton/Skeleton';
const formatTime = (ms) => {
  if (!ms || ms < 0) return '00:00:00';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};


const formatRates = (court) =>
  `Cao điểm ${formatMoney(court.peakPricePerHour)} · Thấp điểm ${formatMoney(court.offpeakPricePerHour)}/giờ`;

const errorMessageOf = (err, fallback) =>
  err.response?.data?.errors?.[0]?.message || err.response?.data?.message || err.message || fallback;

// Backend trả về `state` đã gộp sẵn vòng đời sân + việc có phiên chơi đang mở
const mapStatus = (c) => {
  if (c.state === 'PLAYING') return 'busy';
  if (c.state === 'MAINTENANCE') return 'maintenance';
  if (c.state === 'INACTIVE') return 'inactive';
  return 'open';
};

// Transform API court → local state format
const mapCourt = (c) => {
  const activeSession = c.sessions?.find(s => s.status === 'playing') || null;
  return {
    id: c.id,
    name: c.name,
    peakPricePerHour: Number(c.peakPricePerHour || 0),
    offpeakPricePerHour: Number(c.offpeakPricePerHour || 0),
    note: c.note || '',
    status: mapStatus(c),
    session: activeSession ? {
      id: activeSession.id,
      startTime: new Date(activeSession.startTime).getTime(),
      playerName: activeSession.customer?.fullName || 'Khách vãng lai',
      customerId: activeSession.customerId,
    } : null,
    extras: [],
  };
};

export default function CourtsPage() {
  const { selectedBranchId, activeTimezone } = useBranch() || {};
  const [courts, setCourts] = useState([]);
  const [extrasList, setExtrasList] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal States
  const [activeModal, setActiveModal] = useState(null); // 'open' | 'checkout' | 'extra' | 'return' | 'switch' | 'courtModal'
  const [courtFormMode, setCourtFormMode] = useState('add'); // 'add' | 'edit'
  const [editingCourtId, setEditingCourtId] = useState(null);
  const [courtFormData, setCourtFormData] = useState({
    name: '',
    peakPricePerHour: 100000,
    offpeakPricePerHour: 80000,
    note: '',
  });

  const [playerNameInput, setPlayerNameInput] = useState('');
  const [playerPhoneInput, setPlayerPhoneInput] = useState('');
  // Kế hoạch 80: chọn nhiều loại nước / cầu trong một lần — { [extraId]: số lượng }.
  const [extraQtys, setExtraQtys] = useState({});
  const [returnItems, setReturnItems] = useState({});
  const [targetSwitchId, setTargetSwitchId] = useState('');
  // Modal thanh toán: { loading, error, preview, submitting, receipt }. Số tiền
  // luôn do server tính (GET /sessions/:id → checkoutPreview), không tự nhân giờ
  // chơi với giá ở trình duyệt nữa.
  const [checkout, setCheckout] = useState(null);
  // Kế hoạch 79 đợt 4: phương thức, giảm giá có lý do, tiền khách đưa (chỉ để thu ngân đọc, không gửi server).
  const emptyPay = { method: 'cash', discount: '', percent: false, reason: '', given: '' };
  const [pay, setPay] = useState(emptyPay);
  const [transferEnabled, setTransferEnabled] = useState(false);
  // Tạm tính khi sân đang chơi: { [courtId]: { loading, preview, error } } — chỉ tải khi bấm.
  const [estimates, setEstimates] = useState({});
  const { user } = useAuth() || {};

  // Khoá thao tác đang gửi (FE-01): double-click "Thêm món"/"Trả đồ" từng gửi
  // hai request — tính tiền và trừ/cộng kho hai lần. Ref chặn ngay trong cùng
  // tick (state `submitting` chỉ có hiệu lực sau lần render kế tiếp).
  const submitLock = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const runOnce = async (task) => {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      await task();
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  // 'live' | 'reconnecting' — hiện dòng báo khi mất kết nối realtime (RUN-01).
  const [realtimeStatus, setRealtimeStatus] = useState('live');

  // Chuyển khoản chỉ hiện khi chi nhánh đã cấu hình (giống màn bán lẻ): chưa biết thì coi như tắt.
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

  const loadEstimate = async (court) => {
    setEstimates((m) => ({ ...m, [court.id]: { loading: true } }));
    try {
      const res = await sessionService.getById(court.session.id);
      const preview = res.data?.data?.checkoutPreview;
      setEstimates((m) => ({ ...m, [court.id]: preview ? { preview, at: Date.now() } : { error: 'Phiên đã đóng ở thiết bị khác.' } }));
    } catch {
      setEstimates((m) => ({ ...m, [court.id]: { error: 'Chưa tính được, thử lại.' } }));
    }
  };

  // Fetch danh sách sân từ API
  const fetchCourts = async () => {
    try {
      const res = await courtService.getAllCourts();
      const apiCourts = res.data?.data || res.data || [];
      const mapped = (Array.isArray(apiCourts) ? apiCourts : []).map(mapCourt);

      // Load extras cho các sân đang chơi
      const withExtras = await Promise.all(mapped.map(async (court) => {
        if (court.session) {
          try {
            const extrasRes = await sessionService.getExtras(court.session.id);
            const extrasData = extrasRes.data?.data || extrasRes.data || [];
            court.extras = (Array.isArray(extrasData) ? extrasData : []).map(se => ({
              id: se.extraId || se.id,
              name: se.extra?.name || se.name || 'N/A',
              price: Number(se.unitPrice || se.price || 0),
              qty: se.quantity || se.qty || 0,
            }));
          } catch { /* ignore */ }
        }
        return court;
      }));

      setCourts(withExtras);
    } catch (err) {
      setError(err.message || 'Không tải được danh sách sân');
    }
  };

  const fetchExtras = async () => {
    try {
      const res = await accessoryService.getAllAccessories();
      const data = res.data?.data || res.data || [];
      setExtrasList((Array.isArray(data) ? data : []).map(e => ({
        id: e.id,
        name: e.name,
        price: Number(e.price),
        unit: 'cái',
        stock: e.stockQuantity,
      })));
    } catch { /* ignore */ }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchCourts(), fetchExtras()]);
      setLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Đồng bộ realtime giữa nhiều thiết bị: thiết bị khác mở/đóng/chuyển sân
  // thì trang này tự cập nhật, không cần F5 (docs/05-extra/01-audit/RealtimeCourtSync.md).
  // Nhận sự kiện là fetch lại TOÀN BỘ danh sách sân, không tự ráp state từ
  // payload — tránh sự kiện đến sai thứ tự làm UI kẹt sai trạng thái.
  useEffect(() => {
    const close = connectRealtimeStream({
      branchId: selectedBranchId,
      onEvent: (eventName) => {
        if (eventName === 'court:updated') fetchCourts();
      },
      // Kết nối lại sau khi mất: có thể đã lỡ sự kiện trong lúc đó.
      onReconnect: () => fetchCourts(),
      onStatusChange: setRealtimeStatus
    });
    // Tab quay lại foreground trên di động: trình duyệt di động thường tạm
    // ngưng kết nối SSE nền khi chuyển app, có thể đã bỏ lỡ sự kiện trong
    // lúc đó — fetch lại ngay 1 lần cho chắc.
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchCourts();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      close();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedBranchId]);

  // CRUD Sân
  const handleOpenAddCourtModal = () => {
    setCourtFormMode('add');
    setEditingCourtId(null);
    setCourtFormData({
      name: `Sân ${courts.length + 1}`,
      peakPricePerHour: 100000,
      offpeakPricePerHour: 80000,
      note: '',
    });
    setActiveModal({ type: 'courtModal' });
  };

  const handleOpenEditCourtModal = (court) => {
    setCourtFormMode('edit');
    setEditingCourtId(court.id);
    setCourtFormData({
      name: court.name,
      peakPricePerHour: court.peakPricePerHour || 100000,
      offpeakPricePerHour: court.offpeakPricePerHour || 80000,
      note: court.note || '',
    });
    setActiveModal({ type: 'courtModal' });
  };

  const handleSaveCourt = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: courtFormData.name,
        peakPricePerHour: Number(courtFormData.peakPricePerHour),
        offpeakPricePerHour: Number(courtFormData.offpeakPricePerHour),
        note: courtFormData.note || null,
      };

      if (courtFormMode === 'edit') {
        await courtService.updateCourt(editingCourtId, payload);
      } else {
        await courtService.createCourt(payload);
      }
      await fetchCourts();
      setActiveModal(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi lưu thông tin sân');
    }
  };

  const handleDeleteCourt = async (courtId, courtName) => {
    if (!(await confirmDialog({ title: 'Xoá sân', message: `Bạn có chắc muốn xoá sân "${courtName}"?`, confirmText: 'Xoá', danger: true }))) return;
    try {
      await courtService.deleteCourt(courtId);
      await fetchCourts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi xoá sân');
    }
  };

  // Operations
  const handleOpenCourt = (courtId) => {
    const court = courts.find((c) => c.id === courtId);
    setActiveModal({ type: 'open', courtId, courtName: court.name });
    setPlayerNameInput('');
    setPlayerPhoneInput('');
  };

  const confirmOpen = (e) => {
    e.preventDefault();
    if (!playerNameInput.trim()) return;
    return runOnce(async () => {
      try {
        await courtService.openCourt(activeModal.courtId, {
          guestName: playerNameInput.trim(),
          guestPhone: playerPhoneInput.trim() || undefined
        });
        await fetchCourts();
        setActiveModal(null);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Lỗi mở sân');
      }
    });
  };

  // Hỏi server số tiền nếu thanh toán ngay bây giờ. Server chốt luôn giờ kết thúc
  // của số này (`endTime`); xác nhận thì gửi lại đúng mốc đó, nên hoá đơn ra đúng
  // số thu ngân vừa đọc cho khách — kể cả giờ cao/thấp điểm và các lần đổi sân.
  const loadCheckoutPreview = async (court) => {
    setCheckout({ loading: true, error: null, preview: null, submitting: false, receipt: null });
    try {
      const res = await sessionService.getById(court.session.id);
      const preview = res.data?.data?.checkoutPreview;
      if (!preview) {
        throw new Error('Phiên chơi này đã được đóng ở thiết bị khác. Đóng cửa sổ để xem trạng thái sân mới nhất.');
      }
      setCheckout({ loading: false, error: null, preview, submitting: false, receipt: null });
    } catch (err) {
      setCheckout({ loading: false, error: errorMessageOf(err, 'Không tính được số tiền'), preview: null, submitting: false, receipt: null });
    }
  };

  const handleCheckout = (courtId) => {
    const court = courts.find(c => c.id === courtId);
    setPay(emptyPay);
    setActiveModal({ type: 'checkout', courtId, court });
    loadCheckoutPreview(court);
  };

  const closeCheckout = () => {
    setActiveModal(null);
    setCheckout(null);
  };

  const confirmCheckout = async () => {
    const { court } = activeModal;
    const discountValue = resolveDiscount({ base: checkout.preview.totalAmount, amount: pay.discount, percent: pay.percent });
    if (discountValue > 0 && !pay.reason.trim()) {
      setCheckout((prev) => ({ ...prev, error: 'Giảm giá cần ghi lý do.' }));
      return;
    }
    setCheckout((prev) => ({ ...prev, submitting: true, error: null }));
    try {
      const res = await paymentService.checkout({
        sessionId: court.session.id,
        paymentMethod: pay.method === 'transfer' && transferEnabled ? 'transfer' : 'cash',
        endTime: checkout.preview.endTime,
        ...(discountValue > 0
          ? { discountAmount: Number(pay.discount), isDiscountPercent: pay.percent, discountReason: pay.reason.trim() }
          : {}),
      });
      setCheckout((prev) => ({ ...prev, submitting: false, receipt: res.data.data }));
      fetchCourts();
    } catch (err) {
      setCheckout((prev) => ({ ...prev, submitting: false, error: errorMessageOf(err, 'Lỗi thanh toán') }));
    }
  };

  const handleAddExtra = (courtId) => {
    const court = courts.find(c => c.id === courtId);
    setActiveModal({ type: 'extra', courtId, court });
    setExtraQtys({});
  };

  // Gửi lần lượt từng món (API thêm một món mỗi lần, không đổi). Món nào lỗi (thường là hết kho) thì báo rõ, món đã thêm vẫn giữ.
  const confirmAddExtra = () => {
    const picks = extrasToAdd(extraQtys, extrasList);
    if (!picks.length) return;
    const court = courts.find(c => c.id === activeModal.courtId);
    return runOnce(async () => {
      const results = [];
      for (const pick of picks) {
        try {
          await sessionService.addExtra(court.session.id, { extraId: pick.extraId, quantity: pick.quantity });
          results.push({ ...pick, ok: true });
        } catch (err) {
          results.push({ ...pick, ok: false, error: err.response?.data?.message || 'Lỗi thêm món' });
        }
      }
      await Promise.all([fetchCourts(), fetchExtras()]);
      const summary = addExtrasSummary(results);
      if (summary.kind === 'ok') {
        toast.success(summary.message);
        setActiveModal(null);
      } else {
        // Giữ hộp mở, bỏ các món đã thêm để bấm lại không thêm trùng.
        toast.error(summary.message);
        setExtraQtys((prev) => {
          const next = { ...prev };
          results.filter((r) => r.ok).forEach((r) => { delete next[r.extraId]; });
          return next;
        });
      }
    });
  };

  const handleReturnExtra = (courtId) => {
    const court = courts.find(c => c.id === courtId);
    const initialReturns = {};
    court.extras.forEach(e => { initialReturns[e.id] = 0; });
    setReturnItems(initialReturns);
    setActiveModal({ type: 'return', courtId, court });
  };

  const confirmReturnExtra = () => {
    const court = courts.find(c => c.id === activeModal.courtId);
    return runOnce(async () => {
      try {
        // Tuần tự: một dòng lỗi thì dừng ở đó, không để nửa được nửa không.
        for (const [extraId, returnQuantity] of Object.entries(returnItems)) {
          if (returnQuantity <= 0) continue;
          await sessionService.returnExtra(court.session.id, {
            extraId: parseInt(extraId),
            returnQuantity,
          });
        }
        setActiveModal(null);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Lỗi trả đồ');
      } finally {
        await Promise.all([fetchCourts(), fetchExtras()]);
      }
    });
  };

  const changeCourtStatus = async (courtId, status) => {
    try {
      await courtService.updateStatus(courtId, status);
      await fetchCourts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi chuyển trạng thái');
    }
  };

  const handleSwitchCourt = (courtId) => {
    const court = courts.find(c => c.id === courtId);
    const availableTargets = courts.filter(c => c.status === 'open' && c.id !== courtId);
    setActiveModal({ type: 'switch', courtId, court, availableTargets });
    setTargetSwitchId(availableTargets[0]?.id || '');
  };

  const confirmSwitchCourt = () => {
    if (!targetSwitchId) return;
    return runOnce(async () => {
      try {
        await courtService.transferCourt(activeModal.courtId, {
          targetCourtId: parseInt(targetSwitchId),
        });
        await fetchCourts();
        setActiveModal(null);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Lỗi đổi sân');
      }
    });
  };

  if (loading) return <AdminPageSkeleton variant="cards" label="Đang tải danh sách sân…" action />;
  if (error) return <div className="p-8 text-rose-600 dark:text-rose-400">❌ {error}</div>;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Quản lý sân</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tự động đếm giờ, tính tiền sân, gọi đồ, trả đồ dư & cập nhật thông tin sân.</p>
          {realtimeStatus === 'reconnecting' && (
            <p role="status" className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              ⚠️ Mất kết nối realtime — đang kết nối lại, trạng thái sân có thể chưa mới nhất
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex shrink-0 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 px-4 py-2 text-center">
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Đang chơi</span>
              <p className="text-base font-bold text-rose-600 dark:text-rose-400">{courts.filter(c => c.status === 'busy').length} sân</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 px-4 py-2 text-center">
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Sân trống</span>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">{courts.filter(c => c.status === 'open').length} sân</p>
            </div>
          </div>
          <button
            onClick={handleOpenAddCourtModal}
            className={BUTTON_CLASS.primary}
          >
            + Thêm sân
          </button>
        </div>
      </div>

      {/* Grid Sân */}
      {/* Kế hoạch 80: thẻ gọn — 4 cột trên laptop, 2 cột trên điện thoại; sân đang chơi rộng 2 cột (có đồng hồ, tạm tính,
          dịch vụ). `items-start`: thẻ sân trống giữ chiều cao riêng, không bị kéo cao theo thẻ đang chơi. */}
      <div className="grid grid-cols-2 items-start gap-3 sm:gap-4 xl:grid-cols-4">
        {courts.map((court) => {
          const isBusy = court.status === 'busy';
          const isOpen = court.status === 'open';
          const isMaint = court.status === 'maintenance';
          const isInactive = court.status === 'inactive';

          // Kẹp về 0: đồng hồ trình duyệt có thể chậm hơn server vài giây, để âm
          // thì đồng hồ giờ chơi hiện ra số âm ngay khi vừa mở sân.
          const elapsed = isBusy && court.session ? Math.max(0, now - court.session.startTime) : 0;
          // Không tự tính tiền sân ở đây nữa: số cũ luôn nhân giá cao điểm và không biết
          // đổi sân. Tiền sân chỉ hiện ở modal thanh toán, do server tính.
          const extrasFee = court.extras.reduce((sum, e) => sum + e.price * e.qty, 0);

          return (
            <div
              key={court.id}
              className={`${isBusy ? 'col-span-2' : ''} rounded-2xl border p-3 sm:p-4 transition shadow-sm flex flex-col justify-between ${
                isBusy
                  ? 'border-rose-500/40 bg-gradient-to-b from-white via-white to-rose-50 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/20 shadow-rose-100 dark:shadow-rose-950/10'
                  : isOpen
                  ? 'border-emerald-500/30 bg-white dark:bg-slate-900/90 hover:border-emerald-500/50 shadow-slate-200/40 dark:shadow-slate-950/20'
                  : 'border-amber-500/30 bg-slate-50 dark:bg-slate-900/60 opacity-80'
              }`}
            >
              <div>
                {/* Tên + giá + trạng thái; mọi việc ít dùng nằm trong nút "⋯" (kế hoạch 80). */}
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0 pt-1">
                    <h3 className="text-base font-bold leading-tight text-slate-900 dark:text-slate-100 sm:text-lg">{court.name}</h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatRates(court)}</p>
                    <div className="mt-2">
                      <Badge variant={isBusy ? 'rose' : isOpen ? 'emerald' : isInactive ? 'slate' : 'amber'}>
                        {isBusy ? 'Đang chơi' : isOpen ? 'Trống' : isInactive ? 'Ngưng khai thác' : 'Bảo trì'}
                      </Badge>
                    </div>
                  </div>
                  <CourtActionsMenu
                    court={court}
                    onSelect={(key) => {
                      if (key === 'edit') handleOpenEditCourtModal(court);
                      else if (key === 'delete') handleDeleteCourt(court.id, court.name);
                      else changeCourtStatus(court.id, key);
                    }}
                  />
                </div>

                {/* Body Content */}
                {isBusy && court.session && (
                  <div className="mt-4 space-y-4">
                    <div className="rounded-2xl border border-rose-500/20 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Khách hàng:</p>
                        <p className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">👤 {court.session.playerName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Thời gian chơi:</p>
                        <p className="text-lg font-bold text-rose-600 dark:text-rose-400 font-mono tracking-wider animate-pulse">
                          ⏱ {formatTime(elapsed)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 p-4 space-y-2 text-xs">
                      {/* Tạm tính (kế hoạch 79): đúng nguồn số của hộp đóng sân, chỉ tải khi bấm. */}
                      {(() => {
                        const est = estimates[court.id];
                        return (
                          <div className="flex items-center justify-between gap-3 text-slate-500 dark:text-slate-400" aria-live="polite">
                            <span>Tới giờ này:</span>
                            {est?.preview ? (
                              <span className="text-right">
                                <strong className="text-sm text-slate-900 dark:text-white">{formatMoney(est.preview.totalAmount)}</strong>
                                <span className="block text-[11px]">sân {formatMoney(est.preview.courtFee)}{est.preview.extrasFee > 0 ? ` + phụ kiện ${formatMoney(est.preview.extrasFee)}` : ''}</span>
                                <button type="button" onClick={() => loadEstimate(court)} className="inline-flex min-h-[44px] items-center px-1 text-xs font-semibold text-emerald-700 underline dark:text-emerald-400">Tính lại</button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => loadEstimate(court)}
                                disabled={est?.loading}
                                className="min-h-[44px] rounded-lg border border-emerald-500/40 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-60 dark:text-emerald-300"
                              >
                                {est?.loading ? 'Đang tính…' : est?.error ? 'Thử lại' : 'Xem tạm tính'}
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      {court.extras.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="text-slate-500 dark:text-slate-400 font-medium">Dịch vụ đi kèm:</p>
                            <button
                              type="button"
                              onClick={() => handleReturnExtra(court.id)}
                              className="min-h-[44px] rounded-lg px-2 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-400"
                            >
                              Trả lại đồ
                            </button>
                          </div>
                          {/* Cùng một món gọi hai lần là hai dòng cùng id → key kèm vị trí (trước đây React báo trùng key). */}
                          {court.extras.map((e, idx) => (
                            <div key={`${e.id}-${idx}`} className="flex justify-between text-slate-600 dark:text-slate-300">
                              <span>{e.name} ×{e.qty}</span>
                              <span>{formatMoney(e.price * e.qty)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {extrasFee > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-sm font-bold text-slate-700 dark:text-slate-200">
                          <span>Phụ kiện đã gọi:</span>
                          <span>{formatMoney(extrasFee)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isInactive && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Không tính vào công suất kinh doanh.</p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-3 space-y-2">
                {isBusy && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddExtra(court.id)}
                        className="min-h-[44px] rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 text-sm font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition"
                      >
                        Thêm nước / cầu
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchCourt(court.id)}
                        className="min-h-[44px] rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 text-sm font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition"
                      >
                        Đổi sân
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCheckout(court.id)}
                      className="min-h-[44px] w-full rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/30 hover:bg-emerald-400 transition"
                    >
                      Đóng sân & tính tiền
                    </button>
                  </>
                )}

                {isOpen && (
                  <button
                    type="button"
                    onClick={() => handleOpenCourt(court.id)}
                    className="min-h-[44px] w-full rounded-xl bg-emerald-500 px-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition"
                  >
                    Mở sân
                  </button>
                )}

                {(isMaint || isInactive) && (
                  <button
                    type="button"
                    onClick={() => changeCourtStatus(court.id, 'active')}
                    className="min-h-[44px] w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
                  >
                    {isMaint ? 'Xong bảo trì, mở lại' : 'Khai thác trở lại'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* --- MODAL TẠO / SỬA THÔNG TIN SÂN --- */}
      <Modal
        isOpen={activeModal?.type === 'courtModal'}
        onClose={() => setActiveModal(null)}
        title={courtFormMode === 'edit' ? 'Chỉnh Sửa Thông Tin Sân' : 'Thêm Sân Mới'}
      >
        <form onSubmit={handleSaveCourt} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Tên sân *</label>
            <input
              type="text"
              required
              value={courtFormData.name}
              onChange={(e) => setCourtFormData({ ...courtFormData, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              placeholder="VD: Sân 7 (VIP)"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Giá cao điểm (/giờ) *</label>
              <input
                type="number"
                required
                value={courtFormData.peakPricePerHour}
                onChange={(e) => setCourtFormData({ ...courtFormData, peakPricePerHour: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Giá thấp điểm (/giờ) *</label>
              <input
                type="number"
                required
                value={courtFormData.offpeakPricePerHour}
                onChange={(e) => setCourtFormData({ ...courtFormData, offpeakPricePerHour: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Ghi chú sân</label>
            <input
              type="text"
              value={courtFormData.note}
              onChange={(e) => setCourtFormData({ ...courtFormData, note: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              placeholder="VD: Sân thảm Yonex cao cấp..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm"
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              {courtFormMode === 'edit' ? 'Lưu Thông Tin' : 'Tạo Sân'}
            </button>
          </div>
        </form>
      </Modal>

      {/* --- CÁC MODAL THAO TÁC SÂN KHÁC --- */}
      <Modal
        isOpen={activeModal?.type === 'open'}
        busy={submitting}
        onClose={() => setActiveModal(null)}
        title={`Mở Sân: ${activeModal?.courtName}`}
      >
        <form onSubmit={confirmOpen} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Tên khách hàng hoặc tên nhóm *</label>
            <input
              type="text"
              required
              autoFocus
              value={playerNameInput}
              onChange={(e) => setPlayerNameInput(e.target.value)}
              placeholder="Nhập tên khách (VD: Anh Hùng...)"
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Số điện thoại</label>
            <input
              type="tel"
              value={playerPhoneInput}
              onChange={(e) => setPlayerPhoneInput(e.target.value)}
              placeholder="Không bắt buộc — có SĐT thì lần sau nhận ra khách cũ"
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setActiveModal(null)} className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm">Huỷ</button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-wait">{submitting ? 'Đang mở sân…' : 'Bắt đầu tính giờ'}</button>
          </div>
        </form>
      </Modal>

      {activeModal?.type === 'checkout' && checkout && (() => {
        const { court } = activeModal;
        const { loading: previewLoading, error: checkoutError, preview, submitting, receipt } = checkout;
        const secondaryButton = 'whitespace-nowrap rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm';
        const row = (label, value, valueClass = 'font-semibold text-slate-700 dark:text-slate-200') => (
          <div className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">{label}</span><span className={valueClass}>{value}</span></div>
        );
        const discountValue = preview ? resolveDiscount({ base: preview.totalAmount, amount: pay.discount, percent: pay.percent }) : 0;
        const toCollect = preview ? Math.max(0, preview.totalAmount - discountValue) : 0;
        const change = cashChange(toCollect, pay.given);
        const payInput = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white';
        const endedAt = preview
          ? new Date(preview.endTime).toLocaleTimeString('vi-VN', activeTimezone ? { timeZone: activeTimezone } : undefined)
          : null;

        return (
          <Modal isOpen={true} busy={submitting} onClose={closeCheckout} title={receipt ? `Đã thanh toán ${court.name}` : `Đóng sân & tính tiền · ${court.name}`}>
            <div className="space-y-4">
              {previewLoading && (
                <SkeletonRegion label="Đang tính tiền…" className="space-y-3">
                  {[0, 1, 2].map((i) => <div key={i} className="flex justify-between"><Bone className="h-4 w-28" /><Bone className="h-4 w-20" /></div>)}
                  <Bone className="h-8 w-full" />
                </SkeletonRegion>
              )}

              {!previewLoading && !preview && (
                <>
                  <p className="rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">{checkoutError}</p>
                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={closeCheckout} className={secondaryButton}>Đóng</button>
                    <button onClick={() => loadCheckoutPreview(court)} className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400">Tính lại</button>
                  </div>
                </>
              )}

              {preview && !receipt && (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/80 p-4 space-y-2 text-sm">
                    {row('Khách hàng:', court.session.playerName, 'font-bold text-slate-900 dark:text-slate-100')}
                    {row('Thời gian chơi:', formatTime(preview.durationSeconds * 1000), 'font-mono font-bold text-rose-600 dark:text-rose-400')}
                    {row('Tính đến:', endedAt, 'font-mono text-slate-600 dark:text-slate-300')}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      {row('Tiền sân:', formatMoney(preview.courtFee))}
                      {preview.extrasFee > 0 && row('Phụ kiện:', formatMoney(preview.extrasFee))}
                    </div>
                    {discountValue > 0 && row('Giảm giá:', `-${formatMoney(discountValue)}`, 'font-semibold text-amber-700 dark:text-amber-300')}
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-base font-bold">
                      <span className="text-slate-700 dark:text-slate-200">Cần thu</span>
                      <span className="text-xl text-emerald-600 dark:text-emerald-400">{formatMoney(toCollect)}</span>
                    </div>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="mb-1 text-xs font-bold text-slate-600 dark:text-slate-300">Phương thức</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {[['cash', 'Tiền mặt'], ['transfer', 'Chuyển khoản']].map(([value, text]) => {
                        const off = value === 'transfer' && !transferEnabled;
                        return (
                          <label key={value} className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${pay.method === value ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'} ${off ? 'cursor-not-allowed opacity-50' : ''}`}>
                            <input type="radio" name="pay-method" value={value} disabled={off} checked={pay.method === value} onChange={() => setPay((p) => ({ ...p, method: value }))} />
                            {text}
                          </label>
                        );
                      })}
                    </div>
                    {!transferEnabled && <p className="text-[11px] text-slate-500 dark:text-slate-400">Chuyển khoản chưa bật ở chi nhánh này (cần cấu hình tài khoản nhận tiền).</p>}
                  </fieldset>

                  <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                    <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Giảm giá
                      <input type="number" min={0} inputMode="numeric" value={pay.discount} onChange={(e) => setPay((p) => ({ ...p, discount: e.target.value }))} placeholder="Không giảm" className={payInput} />
                    </label>
                    <div className="flex rounded-xl border border-slate-200 p-1 dark:border-slate-700" role="group" aria-label="Đơn vị giảm giá">
                      {[[false, 'đ'], [true, '%']].map(([pct, text]) => (
                        <button key={text} type="button" aria-pressed={pay.percent === pct} onClick={() => setPay((p) => ({ ...p, percent: pct }))} className={`h-9 w-10 rounded-lg text-sm font-bold ${pay.percent === pct ? 'bg-emerald-500 text-slate-950' : 'text-slate-600 dark:text-slate-300'}`}>{text}</button>
                      ))}
                    </div>
                  </div>
                  {discountValue > 0 && (
                    <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Lý do giảm giá (bắt buộc)
                      <input value={pay.reason} maxLength={200} onChange={(e) => setPay((p) => ({ ...p, reason: e.target.value }))} placeholder="Vd: khách quen, sân hỏng đèn 15 phút" className={payInput} />
                      <span className="font-normal text-slate-500 dark:text-slate-400">Nhân viên chỉ được giảm trong mức chính sách của chi nhánh; vượt mức hệ thống sẽ báo và không thu.</span>
                    </label>
                  )}

                  {pay.method === 'cash' && (
                    <div className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
                      <label className="grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                        Khách đưa
                        <input type="number" min={0} inputMode="numeric" value={pay.given} onChange={(e) => setPay((p) => ({ ...p, given: e.target.value }))} placeholder="Nhập số tiền khách đưa" className={payInput} />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {quickCash(toCollect).map((v) => (
                          <button key={v} type="button" onClick={() => setPay((p) => ({ ...p, given: String(v) }))} className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                            {v === toCollect ? 'Đúng số' : formatMoney(v)}
                          </button>
                        ))}
                      </div>
                      {change != null && (
                        <p className={`text-sm font-bold ${change < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-white'}`} aria-live="polite">
                          {change < 0 ? `Khách đưa thiếu ${formatMoney(-change)}` : `Tiền thối: ${formatMoney(change)}`}
                        </p>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tiền sân đã tính theo giờ cao điểm/thấp điểm và các lần đổi sân. Hoá đơn chốt đúng số này nếu xác nhận trong 10 phút.
                  </p>
                  {checkoutError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                      <span>{checkoutError}</span>
                      <button onClick={() => loadCheckoutPreview(court)} className="font-semibold underline">Tính lại</button>
                    </div>
                  )}
                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={closeCheckout} className={secondaryButton}>Quay lại</button>
                    <button onClick={confirmCheckout} disabled={submitting} className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60">
                      {submitting ? 'Đang thanh toán…' : pay.method === 'transfer' ? 'Tạo mã QR & chốt hoá đơn' : `Đã thu ${formatMoney(toCollect)} · chốt hoá đơn`}
                    </button>
                  </div>
                </>
              )}

              {receipt && (
                <>
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-4 space-y-2 text-sm">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300">Hoá đơn {receipt.invoiceNo}</p>
                    {row('Phương thức:', receipt.paymentMethod === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt')}
                    {row('Tiền sân:', formatMoney(receipt.courtFee))}
                    {receipt.extrasFee > 0 && row('Phụ kiện:', formatMoney(receipt.extrasFee))}
                    {receipt.discountAmount > 0 && row('Giảm giá:', `-${formatMoney(receipt.discountAmount)}`)}
                    <div className="pt-3 border-t border-emerald-500/20 flex justify-between items-center text-base font-bold">
                      <span className="text-slate-700 dark:text-slate-200">ĐÃ THU:</span>
                      <span className="text-xl text-emerald-600 dark:text-emerald-400">{formatMoney(receipt.totalAmount)}</span>
                    </div>
                  </div>
                  {receipt.paymentMethod === 'transfer' && receipt.qrCodeUrl && (
                    <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
                      <img src={receipt.qrCodeUrl} alt={`Mã QR chuyển khoản ${formatMoney(receipt.totalAmount)} cho hoá đơn ${receipt.invoiceNo}`} className="h-48 w-48 rounded-xl bg-white p-2" />
                      <p className="text-center text-xs text-slate-600 dark:text-slate-400">Khách quét mã để chuyển khoản. Hoá đơn tự chuyển "Đã thanh toán" khi ngân hàng báo tiền về.</p>
                    </div>
                  )}
                  {receipt.paymentMethod !== 'transfer' && cashChange(receipt.totalAmount, pay.given) != null && (
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Khách đưa {formatMoney(Number(pay.given))} · {cashChange(receipt.totalAmount, pay.given) < 0 ? `thiếu ${formatMoney(-cashChange(receipt.totalAmount, pay.given))}` : `thối ${formatMoney(cashChange(receipt.totalAmount, pay.given))}`}
                    </p>
                  )}
                  {receipt.totalAmount !== toCollect && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Khác số xem trước ({formatMoney(toCollect)}) vì phụ kiện của phiên vừa thay đổi — thu theo hoá đơn.
                    </p>
                  )}
                  <div className="flex justify-end gap-3 pt-2">
                    <button type="button" onClick={() => window.print()} className={secondaryButton}>In hoá đơn</button>
                    <button type="button" onClick={closeCheckout} className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400">Xong</button>
                  </div>
                  {/* Bản in khổ 80 mm: chỉ hiện khi in (index.css `.print-receipt`). */}
                  <div className="print-receipt" aria-hidden="true">
                    <p className="pr-title">Badminton Digital</p>
                    <p>Hoá đơn {receipt.invoiceNo}</p>
                    <p>{court.name} · {court.session.playerName}</p>
                    <p>{new Date().toLocaleString('vi-VN', activeTimezone ? { timeZone: activeTimezone } : undefined)}</p>
                    <hr />
                    <p className="pr-row"><span>Tiền sân</span><span>{formatMoney(receipt.courtFee)}</span></p>
                    {receipt.extrasFee > 0 && <p className="pr-row"><span>Phụ kiện</span><span>{formatMoney(receipt.extrasFee)}</span></p>}
                    {receipt.discountAmount > 0 && <p className="pr-row"><span>Giảm giá</span><span>-{formatMoney(receipt.discountAmount)}</span></p>}
                    <hr />
                    <p className="pr-row pr-total"><span>Tổng</span><span>{formatMoney(receipt.totalAmount)}</span></p>
                    <p className="pr-row"><span>Phương thức</span><span>{receipt.paymentMethod === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}</span></p>
                    {receipt.paymentMethod !== 'transfer' && cashChange(receipt.totalAmount, pay.given) > 0 && (
                      <>
                        <p className="pr-row"><span>Khách đưa</span><span>{formatMoney(Number(pay.given))}</span></p>
                        <p className="pr-row"><span>Tiền thối</span><span>{formatMoney(cashChange(receipt.totalAmount, pay.given))}</span></p>
                      </>
                    )}
                    <p className="pr-foot">Cảm ơn quý khách!</p>
                  </div>
                </>
              )}
            </div>
          </Modal>
        );
      })()}

      <Modal isOpen={activeModal?.type === 'extra'} busy={submitting} onClose={() => setActiveModal(null)} title={`Thêm nước / cầu · ${activeModal?.court?.name || ''}`}>
        {(() => {
          const picks = extrasToAdd(extraQtys, extrasList);
          const total = picks.reduce((sum, p) => sum + p.quantity * Number(extrasList.find((e) => e.id === p.extraId)?.price || 0), 0);
          return (
            <div className="space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">Chọn số lượng cho từng món, thêm nhiều món một lần.</p>
              <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
                {extrasList.map((item) => {
                  const qty = Number(extraQtys[item.id]) || 0;
                  const out = Number(item.stock) <= 0;
                  return (
                    <li key={item.id} className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${qty > 0 ? 'border-emerald-500/60 bg-emerald-500/5' : 'border-slate-200 dark:border-slate-800'}`}>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{item.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatMoney(item.price)} · {out ? <span className="font-semibold text-rose-600 dark:text-rose-400">hết kho</span> : `kho còn ${item.stock}`}
                        </p>
                      </div>
                      {out ? null : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => setExtraQtys((prev) => ({ ...prev, [item.id]: 1 }))}
                          aria-label={`Thêm ${item.name}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        >
                          <PlusIcon className="h-5 w-5" />
                        </button>
                      ) : (
                        <QuantityStepper
                          value={qty}
                          min={0}
                          max={Math.max(1, Math.min(99, Number(item.stock) || 99))}
                          onChange={(v) => setExtraQtys((prev) => ({ ...prev, [item.id]: v }))}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {picks.length ? <>{picks.length} món · <strong className="text-slate-900 dark:text-white">{formatMoney(total)}</strong></> : 'Chưa chọn món nào'}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setActiveModal(null)} disabled={submitting} className="min-h-[44px] rounded-xl bg-slate-200 px-4 text-sm text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">Huỷ</button>
                  <button type="button" onClick={confirmAddExtra} disabled={submitting || !picks.length} className="min-h-[44px] rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">
                    {submitting ? 'Đang thêm…' : 'Thêm vào sân'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal isOpen={activeModal?.type === 'return'} onClose={() => setActiveModal(null)} title={`↩️ Trả Đồ Dư`}>
        <div className="space-y-4">
          <div className="space-y-3">
            {activeModal?.court?.extras.map((item, idx) => (
              <div key={`${item.id}-${idx}`} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{item.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Đã lấy: {item.qty} • Giá: {formatMoney(item.price)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => setReturnItems({ ...returnItems, [item.id]: Math.max(0, (returnItems[item.id] || 0) - 1) })} className="h-8 w-8 rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 font-bold">-</button>
                  <span className="font-bold text-base text-amber-600 dark:text-amber-400 min-w-6 text-center">{returnItems[item.id] || 0}</span>
                  <button onClick={() => setReturnItems({ ...returnItems, [item.id]: Math.min(item.qty, (returnItems[item.id] || 0) + 1) })} className="h-8 w-8 rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 font-bold">+</button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setActiveModal(null)} className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm">Huỷ</button>
            <button onClick={confirmReturnExtra} disabled={submitting} className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-wait">{submitting ? 'Đang trả…' : 'Xác nhận trả đồ'}</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={activeModal?.type === 'switch'} onClose={() => setActiveModal(null)} title={`Đổi Sân`}>
        <div className="space-y-4">
          <select value={targetSwitchId} onChange={(e) => setTargetSwitchId(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 px-4 py-2.5 text-sm">
            {activeModal?.availableTargets?.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {formatRates(c)}</option>
            ))}
          </select>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Thời gian đã chơi ở {activeModal?.court?.name} vẫn tính theo giá sân này; giá sân mới chỉ áp từ lúc đổi.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setActiveModal(null)} className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm">Huỷ</button>
            <button onClick={confirmSwitchCourt} disabled={submitting} className="rounded-xl bg-sky-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60 disabled:cursor-wait">{submitting ? 'Đang đổi sân…' : 'Xác nhận đổi sân'}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
