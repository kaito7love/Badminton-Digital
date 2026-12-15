import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { StatBox } from '../../components/UIComponents';
import { reportService } from '../../services/apiServices';
import { useTheme } from '../../contexts/ThemeContext';
import { getChartColors } from '../../utils/chartColors';
import { toast } from '../../utils/toast';
import { formatMoney } from '../../utils/displayLabels';
import { useBranch } from '../../contexts/BranchContext';
import { todayInZone, DEFAULT_TIMEZONE } from '../../utils/datetime';
import { allTimeLabel, compactMoney, revenueSeries, seriesPeriodLabel } from '../../utils/revenueSeries';

import { AdminPageSkeleton } from '../../components/skeleton/Skeleton';
// Khi request dạng blob bị lỗi, backend vẫn trả JSON -> phải đọc blob ra text mới lấy được message
const readBlobError = async (err) => {
  const blob = err.response?.data;
  if (blob && typeof blob.text === 'function') {
    try {
      const parsed = JSON.parse(await blob.text());
      if (parsed?.message) return parsed.message;
    } catch (parseErr) {
      /* không phải JSON thì bỏ qua, dùng message mặc định */
    }
  }
  return err.message || 'Không xuất được báo cáo';
};

const fileNameFromHeaders = (response, fallback) => {
  const disposition = response.headers?.['content-disposition'];
  const match = disposition && disposition.match(/filename="?([^";]+)"?/i);
  return match ? match[1] : fallback;
};

const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export default function OverviewTab() {
  const { theme } = useTheme();
  const chartColors = getChartColors(theme);
  const { activeTimezone } = useBranch() || {};
  const today = todayInZone(activeTimezone || DEFAULT_TIMEZONE);
  const [revenueData, setRevenueData] = useState([]);
  const [topCourts, setTopCourts] = useState([]);
  const [topAccessories, setTopAccessories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(null);
  const [period, setPeriod] = useState('daily');

  useEffect(() => {
    fetchData();
  }, [period]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [revenueRes, courtsRes, accessoriesRes, dashboardRes] = await Promise.all([
        reportService.getRevenueReport({ period }),
        reportService.getTopCourts(),
        reportService.getTopAccessories(),
        reportService.getDashboard()
      ]);

      setRevenueData(revenueRes.data?.data || []);
      setTopCourts(courtsRes.data?.data || []);
      setTopAccessories(accessoriesRes.data?.data || []);
      setSummary(dashboardRes.data?.data || null);
      setLoading(false);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Không tải được dữ liệu báo cáo');
      setLoading(false);
    }
  };

  const exportFile = async (type) => {
    setExporting(type);
    try {
      const isExcel = type === 'Excel';
      const response = isExcel
        ? await reportService.exportExcel({ period: 'daily' })
        : await reportService.exportPdf({ period: 'daily' });

      const fallbackName = `bao-cao-badminton.${isExcel ? 'xlsx' : 'pdf'}`;
      downloadBlob(response.data, fileNameFromHeaders(response, fallbackName));
    } catch (err) {
      toast.error(await readBlobError(err));
    } finally {
      setExporting(null);
    }
  };

  // Kế hoạch 80: đủ từng kỳ liên tiếp (kỳ 0 đồng là cột 0), vẽ cột thay cho đường cong trơn.
  const chartData = revenueSeries(revenueData, period, today);
  const totalRevenue = revenueData.reduce((sum, row) => sum + Number(row.totalRevenue || 0), 0);
  const accessoriesRevenue = topAccessories.reduce((sum, row) => sum + Number(row.totalRevenue || 0), 0);

  if (loading) return <AdminPageSkeleton variant="report" label="Đang tải báo cáo…" header={false} />;
  if (error) return <div className="p-8 text-red-600 dark:text-red-400">Lỗi: {error}</div>;

  return (
    <div className="space-y-8">
      <div className="flex justify-end gap-3">
        <button
          onClick={() => exportFile('Excel')}
          disabled={exporting !== null}
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-60"
        >
          {exporting === 'Excel' ? 'Đang xuất…' : 'Xuất Excel'}
        </button>
        <button
          onClick={() => exportFile('PDF')}
          disabled={exporting !== null}
          className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-60"
        >
          {exporting === 'PDF' ? 'Đang xuất…' : 'Xuất PDF'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <StatBox
          label="Tổng doanh thu"
          value={formatMoney(totalRevenue)}
          subtext={`${period === 'daily' ? allTimeLabel(revenueData) : 'Từ trước tới nay'} · hôm nay ${formatMoney(summary?.todayRevenue)}`}
          highlight
        />
        <StatBox
          label="Sân đang tính giờ (lúc này)"
          value={`${Number(summary?.activeCourts || 0)}/${Number(summary?.operatingCourts ?? summary?.totalCourts ?? 0)}`}
          subtext={`${Number(summary?.occupancyRate || 0)}% sân đang khai thác · chưa gồm sân dùng cho giải/giao lưu`}
          highlight
        />
        <StatBox
          label="Doanh thu phụ kiện / dịch vụ"
          value={formatMoney(accessoriesRevenue)}
          subtext={topAccessories[0]?.extra?.name ? `Từ trước tới nay · bán chạy nhất: ${topAccessories[0].extra.name}` : 'Chưa có dữ liệu'}
        />
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6 shadow-xl shadow-slate-200/40 dark:shadow-slate-950/20">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Doanh thu {period === 'daily' ? 'theo ngày' : period === 'monthly' ? 'theo tháng' : 'theo quý'}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {seriesPeriodLabel(chartData, period)} · tổng {formatMoney(chartData.reduce((sum, p) => sum + p.revenue, 0))}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/60 px-4 py-2">
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Kỳ</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="bg-transparent text-sm text-slate-900 dark:text-slate-200 outline-none cursor-pointer">
              <option value="daily" className="bg-white dark:bg-slate-900">Ngày</option>
              <option value="monthly" className="bg-white dark:bg-slate-900">Tháng</option>
              <option value="quarterly" className="bg-white dark:bg-slate-900">Quý</option>
            </select>
          </div>
        </div>
        <div className="h-80 w-full">
          {chartData.every((p) => p.revenue === 0) ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Chưa có doanh thu trong các kỳ này.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} opacity={0.5} vertical={false} />
                <XAxis dataKey="label" stroke={chartColors.axisTick} tickLine={false} />
                <YAxis width={56} stroke={chartColors.axisTick} tickFormatter={compactMoney} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: chartColors.grid, opacity: 0.4 }}
                  formatter={(v, name, item) => [`${formatMoney(v)} · ${item?.payload?.transactions || 0} giao dịch`, 'Doanh thu']}
                  contentStyle={{ backgroundColor: chartColors.tooltipBg, borderColor: chartColors.tooltipBorder, borderRadius: '12px', color: chartColors.tooltipText }}
                />
                <Bar dataKey="revenue" fill={chartColors.area} radius={[6, 6, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">Top sân được thuê nhiều nhất</h3>
          {topCourts.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có phiên chơi nào.</p>
          ) : (
            <ul className="space-y-3">
              {topCourts.map((court, index) => (
                <li key={court.courtId} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 dark:text-slate-200">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold mr-2">#{index + 1}</span>
                    {court.court?.name || `Sân #${court.courtId}`}
                  </span>
                  <span className="font-semibold text-slate-600 dark:text-slate-300">{Number(court.totalSessions || 0)} phiên</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">Top phụ kiện bán chạy</h3>
          {topAccessories.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa bán phụ kiện nào.</p>
          ) : (
            <ul className="space-y-3">
              {topAccessories.map((item, index) => (
                <li key={item.extraId} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 dark:text-slate-200">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold mr-2">#{index + 1}</span>
                    {item.extra?.name || `Phụ kiện #${item.extraId}`}
                  </span>
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {Number(item.totalQuantitySold || 0)} · {formatMoney(item.totalRevenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
