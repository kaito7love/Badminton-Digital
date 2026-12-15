import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Pagination } from '../../components/UIComponents';
import { employeeService } from '../../services/apiServices';
import { roleOf, canManageStaff } from '../../utils/roles';
import { formatDate } from '../../utils/datetime';
import { serverMessage } from '../../utils/serverMessage';
import { toast } from '../../utils/toast';
import { confirmDialog } from '../../utils/confirmDialog';
import { SkeletonCardGrid, SkeletonRegion } from '../../components/skeleton/Skeleton';
import { employeeName } from './employeeName';

const ROLE_LABEL = { branch_manager: 'Quản lý chi nhánh', employee: 'Nhân viên' };

/**
 * Nhân viên đã nghỉ (kế hoạch 80, chủ dự án 2026-12-15). "Cho nghỉ việc" chỉ ghi `deleted_at`, nên ở đây xem lại được
 * và cho đi làm lại: tài khoản mở lại với mật khẩu cũ, các thiết bị cũ phải đăng nhập lại.
 */
export default function RetiredEmployees({ currentUser, onRestored }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (targetPage) => {
    setLoading(true);
    setError(null);
    try {
      const res = await employeeService.getRetiredEmployees({ page: targetPage });
      const data = res.data?.data || [];
      setRows(Array.isArray(data) ? data : []);
      setMeta(res.data?.meta || null);
    } catch (err) {
      setError(serverMessage(err, 'Không tải được danh sách nhân viên đã nghỉ'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(page); }, [load, page]);

  const handleRestore = async (emp) => {
    const name = employeeName(emp);
    const ok = await confirmDialog({
      title: 'Cho nhân viên đi làm lại',
      message: `"${name}" sẽ quay lại danh sách nhân viên và đăng nhập lại được bằng mật khẩu cũ. Quên mật khẩu thì dùng "Quên mật khẩu" ở trang đăng nhập.`,
      confirmText: 'Cho đi làm lại',
      cancelText: 'Để sau',
    });
    if (!ok) return;
    setBusyId(emp.id);
    try {
      await employeeService.restoreEmployee(emp.id);
      toast.success(`${name} đã đi làm lại.`);
      onRestored?.();
      // Trang hiện tại có thể vừa hết dòng: lùi một trang thay vì để trống.
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else load(page);
    } catch (err) {
      toast.error(serverMessage(err, 'Không cho đi làm lại được'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <SkeletonRegion label="Đang tải danh sách nhân viên đã nghỉ…">
        <SkeletonCardGrid count={3} />
      </SkeletonRegion>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-300">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => load(page)}
          className="mt-3 min-h-[44px] rounded-xl border border-rose-500/40 px-4 font-medium hover:bg-rose-500/10"
        >
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6 shadow-xl shadow-slate-200/40 dark:shadow-slate-950/20">
        {rows.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-8">Chưa có nhân viên nào nghỉ việc.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {rows.map((emp) => {
              const name = employeeName(emp);
              const email = emp.user?.email || '';
              const phone = emp.user?.phone || '';
              const canRestore = canManageStaff(currentUser, emp.user, 'restore');
              const busy = busyId === emp.id;
              return (
                <li
                  key={emp.id}
                  className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/80"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {emp.position || ROLE_LABEL[roleOf(emp.user)] || 'Nhân viên'}
                      </span>
                      <Badge variant="rose">Đã nghỉ</Badge>
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-slate-100">{name}</h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Nghỉ từ {emp.deletedAt ? formatDate(emp.deletedAt) : '—'}
                    </p>
                    {email && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{email}</p>}
                    {phone && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{phone}</p>}
                  </div>
                  {canRestore ? (
                    <div className="border-t border-slate-200 pt-3 dark:border-slate-800/80">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRestore(emp)}
                        className="min-h-[44px] w-full rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-sm font-medium text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-300"
                      >
                        {busy ? 'Đang mở lại…' : 'Cho đi làm lại'}
                      </button>
                    </div>
                  ) : (
                    <p className="border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                      Chỉ admin mới cho tài khoản này đi làm lại được.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Pagination meta={meta} onPageChange={setPage} itemLabel="nhân viên đã nghỉ" />
    </>
  );
}
