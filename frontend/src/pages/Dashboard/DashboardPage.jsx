import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { reportService, courtService, inventoryService } from '../../services/apiServices';
import { useTheme } from '../../contexts/ThemeContext';
import { useBranch } from '../../contexts/BranchContext';
import { getChartColors } from '../../utils/chartColors';
import { formatMoney } from '../../utils/displayLabels';
import { todayInZone, DEFAULT_TIMEZONE } from '../../utils/datetime';
import { compactMoney, lastNDays, revenueSeries, seriesPeriodLabel, shortDayLabel } from '../../utils/revenueSeries';

const COURT_STATE_META = {
  PLAYING: { label: 'Đang chơi', badge: 'Đang chơi', cls: 'text-sky-600 dark:text-sky-400', badgeCls: 'bg-sky-500/10 border-sky-500/30 text-sky-600 dark:text-sky-400' },
  AVAILABLE: { label: 'Sẵn sàng', badge: 'Trống', cls: 'text-emerald-600 dark:text-emerald-400', badgeCls: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' },
  MAINTENANCE: { label: 'Bảo trì', badge: 'Bảo trì', cls: 'text-amber-600 dark:text-amber-400', badgeCls: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400' },
  INACTIVE: { label: 'Ngưng khai thác', badge: 'Ngưng', cls: 'text-slate-500 dark:text-slate-400', badgeCls: 'bg-slate-500/10 border-slate-500/30 text-slate-500 dark:text-slate-400' }
};

export default function DashboardPage() {
  const { theme } = useTheme();
  const chartColors = getChartColors(theme);
  const { activeTimezone } = useBranch() || {};
  // "Hôm nay" theo giờ chi nhánh, không theo đồng hồ máy (kế hoạch 80: biểu đồ đủ 7 ngày tới hôm nay).
  const today = todayInZone(activeTimezone || DEFAULT_TIMEZONE);
  const [summary, setSummary] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [courts, setCourts] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [dashboardRes, revenueRes, courtsRes, extraStockRes, productStockRes] = await Promise.all([
          reportService.getDashboard(),
          // Chỉ xin đúng 7 ngày cần vẽ (tham số from/to API đã có).
          reportService.getRevenueReport({ period: 'daily', from: lastNDays(today, 7)[0], to: today }),
          courtService.getAllCourts(),
          inventoryService.getStockLevels({ limit: 100 }),
          inventoryService.getProductStockLevels({ limit: 100 })
        ]);

        setSummary(dashboardRes.data?.data || null);
        setChartData(revenueSeries(revenueRes.data?.data || [], 'daily', today));
        setCourts(courtsRes.data?.data || []);

        // Bỏ qua dòng tồn kho của sản phẩm/phụ kiện đã bị xoá (extra/variant
        // null do soft-delete) — không phải cảnh báo thật, chỉ là rác còn
        // sót lại từ sản phẩm không còn bán nữa.
        const lowExtras = (extraStockRes.data?.data || [])
          .filter((s) => s.extra && s.quantity <= (s.extra.lowStockThreshold ?? 5))
          .map((s) => ({ name: s.extra.name, quantity: s.quantity }));
        const lowProducts = (productStockRes.data?.data || [])
          .filter((s) => s.variant && s.quantity <= (s.variant.lowStockThreshold ?? 5))
          .map((s) => ({ name: `${s.variant.product?.name || ''} (${s.variant.sku || ''})`, quantity: s.quantity }));
        setLowStockItems([...lowExtras, ...lowProducts].sort((a, b) => a.quantity - b.quantity));
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Lỗi tải dữ liệu');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tải một lần khi mở trang, như trước
  }, []);

  if (loading) return <div className="p-8 text-slate-500 dark:text-slate-400 font-semibold animate-pulse">⚡ Đang kết nối dữ liệu vận hành...</div>;
  if (error) return <div className="p-8 text-rose-600 dark:text-rose-400 font-semibold">❌ Lỗi: {error}</div>;

  const stats = summary
    ? [
        { label: `Doanh thu hôm nay (${shortDayLabel(today)})`, value: formatMoney(summary.todayRevenue), sub: 'Hoá đơn đã thu tiền trong ngày' },
        // Số này chỉ đếm sân đang có phiên tính giờ (court_sessions), không đếm sân đang dùng cho giải/giao lưu — ghi đúng
        // nghĩa thay vì gọi là "tỷ lệ lấp đầy" (kế hoạch 80, quyết định: chỉ đổi nhãn, không sửa backend).
        {
          label: 'Sân đang tính giờ',
          value: `${Number(summary.activeCourts || 0)}/${Number(summary.operatingCourts || 0)}`,
          sub: `${Number(summary.occupancyRate || 0)}% sân đang khai thác · chưa gồm sân dùng cho giải/giao lưu`
        },
        { label: 'Tổng số sân', value: summary.totalCourts, sub: 'Gồm cả sân bảo trì, ngưng khai thác' },
        { label: 'Mặt hàng sắp hết', value: summary.lowStockCount, sub: 'Dưới ngưỡng cảnh báo, tính tới bây giờ' }
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Top Welcome Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Tổng quan vận hành</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">Theo dõi tình trạng sân cầu lông, doanh thu thực tế, lịch đặt sân & cảnh báo kho vật tư.</p>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/80 p-4 sm:p-6 shadow-2xl backdrop-blur-xl hover:border-emerald-500/40 transition">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{item.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 sm:mt-3 sm:text-3xl">{item.value}</p>
            {item.sub && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.sub}</p>}
          </div>
        ))}
      </div>

      {/* Main Charts & Side Cards */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.8fr_1fr]">

        {/* Doanh thu theo ngày: biểu đồ CỘT, đủ 7 ngày (kế hoạch 80). Đường cong trơn trước đây gợi ý số liệu không có thật. */}
        <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/80 p-6 md:p-8 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Doanh thu theo ngày</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Tổng {formatMoney(chartData.reduce((sum, p) => sum + p.revenue, 0))}
              </p>
            </div>
            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">{seriesPeriodLabel(chartData, 'daily')}</span>
          </div>

          <div className="h-[320px] w-full">
            {chartData.every((p) => p.revenue === 0) ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">Chưa có doanh thu trong 7 ngày gần nhất.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={chartColors.grid} strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: chartColors.axisTick, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis width={56} tick={{ fill: chartColors.axisTick, fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={compactMoney} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: chartColors.grid, opacity: 0.4 }}
                    formatter={(v) => [formatMoney(v), 'Doanh thu']}
                    labelFormatter={(label) => label}
                    contentStyle={{ backgroundColor: chartColors.tooltipBg, borderRadius: 16, border: `1px solid ${chartColors.tooltipBorder}`, color: chartColors.tooltipText }}
                  />
                  <Bar dataKey="revenue" fill={chartColors.line} radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right Status Cards */}
        <div className="space-y-6">

          {/* Live Court Status */}
          <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/80 p-6 shadow-2xl backdrop-blur-xl">
            <p className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-slate-400 mb-4">Trạng Thái Sân Hôm Nay</p>
            {courts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có sân nào.</p>
            ) : (
              <div className="space-y-3">
                {courts.map((court) => {
                  const meta = COURT_STATE_META[court.state] || COURT_STATE_META.AVAILABLE;
                  return (
                    <div key={court.id} className="flex items-center justify-between rounded-2xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/60 p-3.5">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{court.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Trạng thái: <span className={`font-semibold ${meta.cls}`}>{meta.label}</span></p>
                      </div>
                      <span className={`rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeCls}`}>{meta.badge}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inventory Alerts */}
          <div className="rounded-3xl border border-amber-500/30 bg-white dark:bg-slate-900/80 p-6 shadow-2xl backdrop-blur-xl">
            <p className="text-xs uppercase font-extrabold tracking-widest text-amber-600 dark:text-amber-400 mb-3">⚠️ Cảnh Báo Kho Thiết Bị</p>
            {lowStockItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Không có sản phẩm nào sắp hết hàng.</p>
            ) : (
              <div className="space-y-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                {lowStockItems.slice(0, 5).map((item, i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span>{item.name}:</span>
                    <span className={`font-bold ${item.quantity <= 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {item.quantity <= 0 ? 'Hết hàng' : `Còn ${item.quantity}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
