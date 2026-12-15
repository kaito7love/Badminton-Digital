import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal, Badge, Pagination, PageHeader, Button } from '../../components/UIComponents';
import { employeeService } from '../../services/apiServices';
import { useAuth } from '../../contexts/AuthContext';
import { roleOf, canManageStaff } from '../../utils/roles';
import { PASSWORD_MIN_LENGTH, PASSWORD_HINT } from '../../utils/passwordRules';
import { serverMessage } from '../../utils/serverMessage';
import { toast } from '../../utils/toast';
import { employeeName } from './employeeName';
import RetiredEmployees from './RetiredEmployees';
import { EMPLOYEE_VIEWS, employeeViewFrom, employeeViewParams } from './employeeView';

import { AdminPageSkeleton } from '../../components/skeleton/Skeleton';
import { confirmDialog } from '../../utils/confirmDialog';
// Nhãn cho những tài khoản không phải nhân viên thường, để người xem hiểu vì
// sao thẻ đó không có nút sửa/xoá.
const ACCOUNT_ROLE_BADGES = {
  admin: { text: 'Admin', variant: 'violet' },
  branch_manager: { text: 'Quản lý chi nhánh', variant: 'sky' },
};

export default function EmployeesPage() {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = employeeViewFrom(searchParams);
  const [employees, setEmployees] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null); // null = Create, object = Edit
  const [formData, setFormData] = useState({
    password: '',
    email: '',
    phone: '',
    fullName: '',
    position: 'Nhân viên',
    shift: 'Ca sáng',
  });

  const fetchEmployees = async (targetPage = page) => {
    try {
      setLoading(true);
      const res = await employeeService.getAllEmployees({ page: targetPage });
      const data = res.data?.data || res.data || [];
      setEmployees(Array.isArray(data) ? data : []);
      setMeta(res.data?.meta || null);
      setLoading(false);
    } catch (err) {
      setError(err.message || 'Lỗi tải danh sách nhân viên');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (view === 'active') fetchEmployees(page);
  }, [page, view]);

  const handleOpenAddModal = () => {
    setEditingEmployee(null);
    setFormData({
      password: '',
      email: '',
      phone: '',
      fullName: '',
      position: 'Nhân viên',
      shift: 'Ca sáng',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (employee) => {
    setEditingEmployee(employee);
    setFormData({
      password: '',
      email: employee.email || employee.user?.email || '',
      phone: employee.phone || employee.user?.phone || '',
      fullName: employee.fullName || employee.name || '',
      position: employee.position || 'Nhân viên',
      shift: employee.shift || 'Ca sáng',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingEmployee) {
        // Edit mode
        await employeeService.updateEmployee(editingEmployee.id, {
          phone: formData.phone,
          position: formData.position,
          shift: formData.shift,
        });
      } else {
        // Create mode
        await employeeService.createEmployee({
          password: formData.password,
          email: formData.email,
          phone: formData.phone,
          fullName: formData.fullName,
          position: formData.position,
          shift: formData.shift,
        });
      }
      setIsModalOpen(false);
      fetchEmployees();
    } catch (err) {
      toast.error(serverMessage(err, 'Lỗi lưu thông tin nhân viên'));
    }
  };

  // "Cho nghỉ việc" (chủ dự án, 2026-12-15): nhân viên nghỉ thì khoá tài khoản nhưng KHÔNG xoá khỏi DB — backend xoá mềm
  // (Employee/User paranoid: chỉ ghi deleted_at), nên hoá đơn, nhật ký, ca làm cũ vẫn còn.
  const handleRetire = async (id, name) => {
    const ok = await confirmDialog({
      title: 'Cho nhân viên nghỉ việc',
      message: `"${name}" sẽ không đăng nhập được nữa và không còn trong danh sách nhân viên. Dữ liệu cũ (hoá đơn, nhật ký, ca làm) vẫn được giữ nguyên.`,
      confirmText: 'Cho nghỉ việc',
      cancelText: 'Giữ lại',
      danger: true,
    });
    if (!ok) return;
    try {
      await employeeService.deleteEmployee(id);
      toast.success(`Đã cho ${name} nghỉ việc.`);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không cho nghỉ việc được');
    }
  };

  // Modal Thêm / Sửa nhân viên — dùng chung cho cả hai tab (nút "+ Thêm nhân viên" nằm ở đầu trang).
  const modal = (
    <Modal
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      title={editingEmployee ? `Chỉnh Sửa Nhân Viên: ${employeeName(editingEmployee)}` : 'Thêm Nhân Viên Mới'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingEmployee && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Mật khẩu *</label>
              <input
                type="password"
                required
                minLength={PASSWORD_MIN_LENGTH}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                placeholder={PASSWORD_HINT}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Họ và tên *</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                placeholder="Nguyễn Văn A"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Email *</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                placeholder="vana@badminton.com"
              />
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Số điện thoại *</label>
          <input
            type="text"
            required
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            placeholder="0901234567"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Chức vụ / Vị trí</label>
            <select
              value={formData.position}
              onChange={(e) => setFormData({ ...formData, position: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="Nhân viên">Nhân viên thu ngân</option>
              <option value="Quản lý sân">Quản lý sân</option>
              <option value="Kỹ thuật">Kỹ thuật / Bảo trì</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Ca làm việc</label>
            <select
              value={formData.shift}
              onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="Ca sáng">Ca sáng (06:00 - 14:00)</option>
              <option value="Ca chiều">Ca chiều (14:00 - 22:00)</option>
              <option value="Ca tối">Ca tối (18:00 - 23:00)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setIsModalOpen(false)}
            className="rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 px-4 py-2 text-sm"
          >
            Huỷ
          </button>
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            {editingEmployee ? 'Lưu Thay Đổi' : 'Thêm Nhân Viên'}
          </button>
        </div>
      </form>
    </Modal>
  );

  const header = (
    <>
      <PageHeader
        title="Quản lý nhân viên"
        description="Danh sách nhân viên, chi nhánh và quyền truy cập hệ thống."
        actions={<Button onClick={handleOpenAddModal}>+ Thêm nhân viên</Button>}
      />
      {/* Đang làm / Đã nghỉ (kế hoạch 80) — lưu trên URL để F5 hay gửi link vẫn đúng tab. */}
      <div role="tablist" aria-label="Lọc nhân viên" className="inline-flex rounded-2xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
        {EMPLOYEE_VIEWS.map((item) => {
          const selected = item.key === view;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => { if (!selected) { setPage(1); setSearchParams(employeeViewParams(searchParams, item.key)); } }}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition ${selected
                ? 'bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </>
  );

  if (view === 'retired') {
    return (
      <div className="space-y-6">
        {header}
        <RetiredEmployees currentUser={currentUser} />
        {modal}
      </div>
    );
  }

  if (loading) return <AdminPageSkeleton variant="table" label="Đang tải danh sách nhân viên…" action />;
  if (error) return <div className="p-8 text-rose-600 dark:text-rose-400">❌ {error}</div>;

  return (
    <div className="space-y-6">
      {header}

      {/* Grid Nhân Viên */}
      <div className="rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90 p-6 shadow-xl shadow-slate-200/40 dark:shadow-slate-950/20">
        {employees.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-8">Chưa có nhân viên nào.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {employees.map((emp) => {
              const name = employeeName(emp);
              const email = emp.email || emp.user?.email || '';
              const phone = emp.phone || emp.user?.phone || '';
              const role = emp.position || emp.role || 'Nhân viên';
              const shift = emp.shift || 'Ca sáng';
              const accountBadge = ACCOUNT_ROLE_BADGES[roleOf(emp.user)];
              const isSelf = currentUser?.id != null && currentUser.id === emp.user?.id;
              const canEdit = canManageStaff(currentUser, emp.user, 'update');
              const canRetire = canManageStaff(currentUser, emp.user, 'delete');

              return (
                <div
                  key={emp.id}
                  className="rounded-3xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/80 p-5 flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">{role}</span>
                      <Badge variant="emerald">{shift}</Badge>
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-slate-100">{name}</h2>
                    {(accountBadge || isSelf) && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {accountBadge && <Badge variant={accountBadge.variant}>{accountBadge.text}</Badge>}
                        {isSelf && <Badge>Tài khoản của bạn</Badge>}
                      </div>
                    )}
                    {email && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">📧 {email}</p>}
                    {phone && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">📞 {phone}</p>}
                  </div>

                  {canEdit || canRetire ? (
                    <div className="flex gap-2 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(emp)}
                          className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100 py-2 font-medium transition"
                        >
                          Sửa
                        </button>
                      )}
                      {canRetire && (
                        <button
                          type="button"
                          onClick={() => handleRetire(emp.id, name)}
                          className="min-h-[44px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 transition"
                        >
                          Cho nghỉ việc
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                      {isSelf
                        ? 'Tài khoản của chính bạn chỉ admin mới sửa hoặc cho nghỉ việc được.'
                        : 'Chỉ admin mới sửa hoặc cho nghỉ việc tài khoản này.'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Pagination meta={meta} onPageChange={setPage} itemLabel="nhân viên" />

      {modal}
    </div>
  );
}
