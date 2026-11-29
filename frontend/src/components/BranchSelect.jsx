import React from 'react';

/**
 * Ô chọn chi nhánh đang xem của admin — dùng chung cho đầu khung quản trị (desktop) và thanh trên cùng
 * của điện thoại (kế hoạch 71 · E1). Đổi chi nhánh thì `onSelect(id)` (BranchContext.selectBranch tải lại trang).
 */
export const BRANCH_SELECT_LABEL = 'Chi nhánh đang xem';

export function BranchSelect({ branches, value, onSelect, className = '' }) {
  return (
    <select
      aria-label={BRANCH_SELECT_LABEL}
      value={value || ''}
      onChange={(e) => onSelect(Number(e.target.value))}
      className={`bg-transparent text-xs font-semibold text-sky-700 dark:text-sky-200 focus:outline-none ${className}`}
    >
      {branches.map((b) => (
        <option key={b.id} value={b.id} className="text-slate-900">{b.name}</option>
      ))}
    </select>
  );
}

/** Khung desktop (≥ 768 px): viên 🏬 + ô chọn, nằm cạnh khối tài khoản. */
export function BranchSwitcherPill({ branches, value, onSelect }) {
  if (!branches?.length) return null;
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2">
      <span className="text-xs" aria-hidden="true">🏬</span>
      <BranchSelect branches={branches} value={value} onSelect={onSelect} />
    </div>
  );
}

/**
 * Điện thoại (< 768 px): thanh mỏng luôn hiện trên cùng, nằm NGOÀI vùng cuộn của trang nên không cần sticky và
 * không che phần tử sticky nào bên trong trang. Chỉ admin có (quản lý chi nhánh / nhân viên bị khoá vào chi nhánh
 * của mình) — nơi gọi quyết định chuyện đó.
 */
export function MobileBranchBar({ branches, value, onSelect }) {
  if (!branches?.length) return null;
  return (
    <div
      data-testid="mobile-branch-bar"
      className="md:hidden shrink-0 flex items-center gap-2 border-b border-sky-500/30 bg-sky-50/95 dark:bg-slate-950/95 px-4 py-2 backdrop-blur-xl"
    >
      <span className="text-sm" aria-hidden="true">🏬</span>
      <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Chi nhánh</span>
      <BranchSelect
        branches={branches}
        value={value}
        onSelect={onSelect}
        className="min-w-0 flex-1 truncate py-1.5 text-sm"
      />
    </div>
  );
}

export default BranchSelect;
