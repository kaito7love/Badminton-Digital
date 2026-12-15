import React, { useState, useEffect, useCallback } from 'react';
import { auditActionLabel, roleLabel, targetLabel } from '../../utils/displayLabels';
import { createPortal } from 'react-dom';
import { auditService } from '../../services/apiServices';
import { formatDateTime } from '../../utils/datetime';
import InlineNotice from '../../components/InlineNotice';
import { SkeletonRegion, SkeletonTableRows, SkeletonText } from '../../components/skeleton/Skeleton';
import {
  EMPTY_FILTERS, ACTION_GROUPS, buildParams, countActiveFilters, actorLabel, outcomeTone, outcomeLabel, deviceLabel, diffEntries, formatValue
} from './auditView';

const TZ = 'Asia/Ho_Chi_Minh';
const box = 'flex items-center gap-2 rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/60 px-3 py-2';
const label = 'text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider';
const input = 'bg-transparent text-sm text-slate-900 dark:text-slate-200 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600';

function Card({ title, value, tone }) {
  const color = tone === 'bad' && value > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white';
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/70 dark:bg-slate-900/50">
      <p className={label}>{title}</p>
      <p className={`mt-1 text-3xl font-black ${color}`}>{value ?? '—'}</p>
    </div>
  );
}

function OutcomeBadge({ outcome }) {
  const bad = outcomeTone(outcome) === 'bad';
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${bad ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}>
      {outcomeLabel(outcome)}
    </span>
  );
}

function Detail({ id, onClose, onOpenRequest }) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    let alive = true;
    setState({ loading: true, data: null, error: null });
    auditService.get(id)
      .then((res) => alive && setState({ loading: false, data: res.data?.data, error: null }))
      .catch((err) => alive && setState({ loading: false, data: null, error: err.response?.data?.message || 'Không tải được chi tiết.' }));
    return () => { alive = false; };
  }, [id]);

  const entry = state.data?.entry;
  const rows = entry ? diffEntries(entry.oldValues, entry.newValues) : [];
  // Vẽ thẳng vào <body>, không vẽ trong vùng nội dung của SidebarLayout (kế hoạch 67): khung `h-screen` của layout có thể
  // bị cuộn (scrollIntoView, focus) và khi đó lớp phủ lệch xuống, để hở một dải không bị làm tối ở trên cùng.
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="h-full w-full max-w-xl overflow-y-auto border-l border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
        aria-label="Chi tiết dòng nhật ký"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white">{entry ? auditActionLabel(entry.action) : '…'}</h3>
            {entry && <p className="break-all font-mono text-xs text-slate-400">{entry.action}</p>}
            {entry && <p className="mt-1 text-xs text-slate-500">#{entry.id} · {formatDateTime(entry.createdAt, TZ)}</p>}
          </div>
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Đóng</button>
        </div>
        {state.loading && <SkeletonRegion label="Đang tải chi tiết…" className="mt-6"><SkeletonText lines={6} /></SkeletonRegion>}
        {state.error && <p className="mt-6 text-sm font-semibold text-rose-600 dark:text-rose-400">{state.error}</p>}
        {entry && (
          <div className="mt-5 space-y-5 text-sm">
            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2">
              <dt className={label}>Người</dt><dd className="text-slate-900 dark:text-slate-100">{actorLabel(entry)}{entry.user?.role?.name ? ` (${roleLabel(entry.user.role.name)})` : ''}</dd>
              <dt className={label}>Chi nhánh</dt><dd className="text-slate-900 dark:text-slate-100">{entry.branch?.name || '—'}</dd>
              <dt className={label}>Đối tượng</dt><dd className="text-slate-900 dark:text-slate-100">{targetLabel(entry.targetType, entry.targetId)}</dd>
              <dt className={label}>Kết quả</dt><dd><OutcomeBadge outcome={entry.outcome} /></dd>
              <dt className={label}>IP</dt><dd className="font-mono text-slate-900 dark:text-slate-100">{entry.ip || '—'}</dd>
              <dt className={label}>Thiết bị</dt><dd className="break-all text-xs text-slate-700 dark:text-slate-300">{deviceLabel(entry.userAgent)}{entry.userAgent && <span className="block text-slate-400">{entry.userAgent}</span>}</dd>
              <dt className={label}>Mã request</dt>
              <dd className="break-all font-mono text-xs text-slate-700 dark:text-slate-300">
                {entry.requestId || '—'}
                {entry.requestId && <button onClick={() => onOpenRequest(entry.requestId)} className="ml-2 font-sans font-bold text-violet-600 underline dark:text-violet-300">Lọc theo mã này</button>}
              </dd>
            </dl>
            {rows.length > 0 && (
              <div>
                <p className={`${label} mb-1.5`}>Thay đổi (cũ → mới)</p>
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.key} className={`border-t border-slate-100 first:border-t-0 dark:border-slate-800/60 ${r.changed ? 'bg-amber-500/10' : ''}`}>
                          <td className="px-3 py-2 font-mono font-bold text-slate-700 dark:text-slate-300">{r.key}</td>
                          <td className="break-all px-3 py-2 text-slate-500">{formatValue(r.before)}</td>
                          <td className="break-all px-3 py-2 text-slate-900 dark:text-white">{r.changed ? `→ ${formatValue(r.after)}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {state.data.related.length > 0 && (
              <div>
                <p className={`${label} mb-1.5`}>Các dòng cùng thao tác ({state.data.related.length})</p>
                <ul className="space-y-1 text-xs">
                  {state.data.related.map((r) => (
                    <li key={r.id} className="font-mono text-slate-700 dark:text-slate-300">#{r.id} · {r.action}{r.targetType ? ` · ${r.targetType}${r.targetId ? ` #${r.targetId}` : ''}` : ''}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}

export default function AuditPage() {
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [facets, setFacets] = useState({ actions: [], branches: [], roles: [] });
  const [summary, setSummary] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState(null); // { message, tone }

  useEffect(() => {
    auditService.facets().then((res) => setFacets(res.data?.data || {})).catch(() => {});
    auditService.summary().then((res) => setSummary(res.data?.data || null)).catch(() => {});
    // Mở thẳng một thao tác từ liên kết /audit?requestId=…
    const requestId = new URLSearchParams(window.location.search).get('requestId');
    if (requestId) setFilters((f) => ({ ...f, requestId }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await auditService.list(buildParams(filters, page));
      setRows(res.data?.data ?? []);
      setMeta(res.data?.meta ?? null);
    } catch (err) {
      setError(err.response?.data?.errors?.[0]?.message || err.response?.data?.message || 'Không tải được nhật ký. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  const set = (name) => (e) => { setFilters((f) => ({ ...f, [name]: e.target.value })); setPage(1); };
  const active = countActiveFilters(filters);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const params = buildParams(filters);
      delete params.page; delete params.limit;
      const res = await auditService.exportCsv(params);
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = (res.headers?.['content-disposition'] || '').match(/filename="?([^";]+)"?/i)?.[1] || 'nhat-ky-he-thong.csv';
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setNotice({ message: 'Đã xuất nhật ký (tối đa 50.000 dòng theo bộ lọc hiện tại).', tone: 'success' });
    } catch (err) {
      setNotice({ message: err.response?.status === 400 ? 'Bộ lọc không hợp lệ — không xuất được.' : 'Không xuất được nhật ký.', tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Nhật ký hệ thống</h1>
          <p className="text-sm font-medium text-slate-500">Ai làm gì, ở đâu, lúc nào, từ máy nào — mọi chi nhánh (chỉ admin).</p>
        </div>
        <button
          onClick={exportCsv}
          disabled={exporting}
          className="rounded-2xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {exporting ? 'Đang xuất…' : 'Xuất CSV'}
        </button>
      </div>

      <InlineNotice message={notice?.message} tone={notice?.tone} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card title="Đăng nhập thất bại (24 giờ)" value={summary?.failedLogins} tone="bad" />
        <Card title="Hành động nhạy cảm (24 giờ)" value={summary?.sensitiveActions} />
        <Card title="Người hoạt động (24 giờ)" value={summary?.activeUsers} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className={box}><span className={label}>Chi nhánh</span>
          <select value={filters.branchId} onChange={set('branchId')} className={input}>
            <option value="">Tất cả</option>
            {facets.branches?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className={box}><span className={label}>Vai trò</span>
          <select value={filters.role} onChange={set('role')} className={input}>
            <option value="">Tất cả</option>
            {facets.roles?.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
        </label>
        <label className={box}><span className={label}>Nhóm</span>
          <select value={ACTION_GROUPS.some((g) => g.value === filters.action) ? filters.action : ''} onChange={set('action')} className={input}>
            {ACTION_GROUPS.map((g) => <option key={g.label} value={g.value}>{g.label}</option>)}
          </select>
        </label>
        <label className={box}><span className={label}>Kết quả</span>
          <select value={filters.outcome} onChange={set('outcome')} className={input}>
            <option value="">Tất cả</option><option value="success">Thành công</option><option value="failure">Thất bại</option>
          </select>
        </label>
        <label className={box}><span className={label}>Từ</span><input type="date" value={filters.from} onChange={set('from')} className={`${input} [color-scheme:light] dark:[color-scheme:dark]`} /></label>
        <label className={box}><span className={label}>Đến</span><input type="date" value={filters.to} onChange={set('to')} className={`${input} [color-scheme:light] dark:[color-scheme:dark]`} /></label>
        <label className={box}><span className={label}>Người</span><input value={filters.q} onChange={set('q')} placeholder="email / tên" className={`${input} w-32`} /></label>
        <label className={box}><span className={label}>IP</span><input value={filters.ip} onChange={set('ip')} placeholder="127.0.0.1" className={`${input} w-28`} /></label>
        <label className={box}><span className={label}>Mã request</span><input value={filters.requestId} onChange={set('requestId')} placeholder="uuid" className={`${input} w-28`} /></label>
        {active > 0 && (
          <button onClick={() => { setFilters({ ...EMPTY_FILTERS }); setPage(1); }} className="rounded-2xl border border-slate-300 bg-slate-100 px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:text-white">
            ✕ Xoá lọc ({active})
          </button>
        )}
        <span className="ml-auto text-xs font-semibold text-slate-500">{meta ? `${meta.total || 0} dòng` : ''}</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800/70 dark:bg-slate-900/50">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800/80 dark:bg-slate-950/60">
                {['Thời gian', 'Người', 'Chi nhánh', 'Hành động', 'Đối tượng', 'Kết quả', 'IP', 'Thiết bị'].map((h) => (
                  <th key={h} className="px-3 py-3 text-left text-[11px] font-black uppercase tracking-wider text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows rows={8} cols={8} />
              ) : error ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">Không có dòng nhật ký nào khớp bộ lọc.</td></tr>
              ) : rows.map((log) => (
                <tr key={log.id} onClick={() => setOpenId(log.id)} className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800/40 dark:hover:bg-slate-800/30">
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{formatDateTime(log.createdAt, TZ)}</td>
                  <td className="px-3 py-3"><p className="font-semibold text-slate-900 dark:text-white">{actorLabel(log)}</p>{log.user?.role?.name && <p className="text-xs text-slate-400">{roleLabel(log.user.role.name)}</p>}</td>
                  <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">{log.branch?.name || '—'}</td>
                  <td className="px-3 py-3 text-xs font-semibold text-violet-700 dark:text-violet-300" title={log.action}>{auditActionLabel(log.action)}</td>
                  <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">{targetLabel(log.targetType, log.targetId)}</td>
                  <td className="px-3 py-3"><OutcomeBadge outcome={log.outcome} /></td>
                  <td className="px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{log.ip || '—'}</td>
                  <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300" title={log.userAgent || ''}>{deviceLabel(log.userAgent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">← Trước</button>
          <span className="text-xs font-semibold text-slate-500">Trang {page} / {meta.totalPages}</span>
          <button disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">Sau →</button>
        </div>
      )}

      {openId && (
        <Detail id={openId} onClose={() => setOpenId(null)} onOpenRequest={(requestId) => { setFilters((f) => ({ ...f, requestId })); setPage(1); setOpenId(null); }} />
      )}
    </div>
  );
}
