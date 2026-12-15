import React from 'react';

/**
 * Khung xương lúc đang tải (skeleton). Thay các dòng chữ "Đang tải…" (kèm biểu tượng đồng hồ cát) đứng một mình giữa trang trắng:
 * người dùng thấy ngay bố cục sắp hiện (tiêu đề, thẻ số, bảng, lưới…), trang không nhảy khi dữ liệu về.
 *
 * - `Bone`: một khối xám nhấp nháy nhẹ; tắt nhấp nháy khi máy bật "giảm chuyển động" (`motion-safe:`).
 * - `SkeletonRegion`: vỏ ngoài cho trình đọc màn hình — `role="status"`, `aria-busy`, chữ ẩn "Đang tải …".
 *   Các khối xương bên trong đều `aria-hidden`, nên trình đọc màn hình chỉ đọc đúng một câu.
 * - Các mẫu dựng sẵn ghép từ `Bone`: đầu trang, thẻ số, lưới thẻ, bảng, danh sách, biểu đồ, biểu mẫu.
 * Màu có cặp sáng/tối nên dùng được ở cả khung quản trị lẫn khung khách (Kinetic).
 */

// `tone="dark"`: trang luôn tối (Trang chủ) — không theo lớp `dark` của <html>.
export function Bone({ className = '', style, tone = 'auto' }) {
  const color = tone === 'dark' ? 'bg-white/10' : 'bg-slate-200 dark:bg-slate-800/80';
  return <div aria-hidden="true" style={style} className={`motion-safe:animate-pulse rounded-lg ${color} ${className}`} />;
}

export function SkeletonRegion({ label = 'Đang tải…', className = '', children }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className} data-skeleton>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

// Độ rộng lệch nhau theo vị trí (không ngẫu nhiên — render trên server/test cho ra cùng kết quả).
const widthAt = (i, base = 55, spread = 40) => `${base + ((i * 37) % spread)}%`;

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className="h-3.5" style={{ width: i === lines - 1 ? '45%' : widthAt(i, 70, 30) }} />
      ))}
    </div>
  );
}

/** Đầu trang quản trị: tiêu đề + một dòng mô tả (+ nút bên phải nếu `action`). */
export function SkeletonPageHeader({ action = false }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between" aria-hidden="true">
      <div className="space-y-2">
        <Bone className="h-7 w-56" />
        <Bone className="h-4 w-80 max-w-full" />
      </div>
      {action && <Bone className="h-11 w-40 rounded-xl" />}
    </div>
  );
}

export function SkeletonStatCards({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/80 dark:bg-slate-900/60 sm:rounded-3xl sm:p-6">
          <Bone className="h-4 w-2/3" />
          <Bone className="h-8 w-1/2" />
          <Bone className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/** Lưới thẻ (sân, sản phẩm, giải đấu…). `cols`: lớp lưới Tailwind viết nguyên chuỗi. */
export function SkeletonCardGrid({ count = 6, cols = 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3', cardClass = 'h-44', withMedia = false }) {
  return (
    <div className={`grid gap-4 ${cols}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/80 dark:bg-slate-900/60 ${withMedia ? '' : cardClass}`}>
          {withMedia && <Bone className="aspect-[4/3] w-full rounded-xl" />}
          <Bone className="h-5" style={{ width: widthAt(i, 50, 35) }} />
          <Bone className="h-3.5 w-2/3" />
          <div className="mt-auto flex gap-2">
            <Bone className="h-6 w-20 rounded-full" />
          </div>
          <Bone className="h-11 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/** Bảng: hàng tiêu đề + `rows` hàng, `cols` cột. Trên điện thoại vẫn giữ chiều cao hàng như bảng thật. */
export function SkeletonTable({ rows = 6, cols = 5 }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60" aria-hidden="true">
      <div className="flex gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        {Array.from({ length: cols }, (_, c) => (
          <Bone key={c} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-slate-100 px-5 py-4 last:border-0 dark:border-slate-800/60">
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="flex-1">
              <Bone className="h-4" style={{ width: widthAt(r + c * 3) }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Các hàng trong <tbody> của một bảng thật đang tải lại (giữ nguyên tiêu đề cột). */
export function SkeletonTableRows({ rows = 5, cols = 5 }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden="true" className="border-t border-slate-200 dark:border-slate-800/60">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-4 py-3.5">
              <Bone className="h-4" style={{ width: widthAt(r + c * 3) }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Danh sách thẻ hàng ngang (lịch đặt, đơn hàng, thông báo). */
export function SkeletonList({ rows = 4, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800/80 dark:bg-slate-900/60">
          <Bone className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className="h-4" style={{ width: widthAt(i, 40, 30) }} />
            <Bone className="h-3 w-1/2" />
          </div>
          <Bone className="hidden h-9 w-24 rounded-xl sm:block" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({ height = 'h-72' }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800/80 dark:bg-slate-900/60" aria-hidden="true">
      <div className="mb-6 flex items-center justify-between">
        <Bone className="h-6 w-48" />
        <Bone className="h-7 w-40 rounded-full" />
      </div>
      <div className={`flex items-end gap-3 ${height}`}>
        {[55, 30, 70, 20, 85, 45, 60].map((h, i) => (
          <Bone key={i} className="flex-1 rounded-t-lg rounded-b-none" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonForm({ fields = 4, cards = 1 }) {
  return (
    <div className="space-y-5" aria-hidden="true">
      {Array.from({ length: cards }, (_, c) => (
        <div key={c} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800/80 dark:bg-slate-900/60">
          <Bone className="h-5 w-48" />
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="space-y-2">
              <Bone className="h-3.5 w-32" />
              <Bone className="h-11 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Trang quản trị dựng sẵn theo kiểu nội dung. `header`: có vẽ đầu trang không (trang trả sớm khi đang tải thì có —
 * để tiêu đề không biến mất rồi hiện lại); tab con nằm dưới đầu trang thật thì để `header={false}`.
 */
export function AdminPageSkeleton({ variant = 'table', label = 'Đang tải trang…', header = true, action = false }) {
  return (
    <SkeletonRegion label={label} className="space-y-6">
      {header && <SkeletonPageHeader action={action} />}
      {variant === 'dashboard' && (
        <>
          <SkeletonStatCards />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.8fr_1fr]">
            <SkeletonChart />
            <SkeletonList rows={4} />
          </div>
        </>
      )}
      {variant === 'cards' && <SkeletonCardGrid count={8} cols="grid-cols-2 xl:grid-cols-4" cardClass="h-40" />}
      {variant === 'table' && <SkeletonTable />}
      {variant === 'list' && <SkeletonList rows={5} />}
      {variant === 'form' && <SkeletonForm fields={3} cards={2} />}
      {variant === 'report' && (
        <>
          <SkeletonStatCards count={3} />
          <SkeletonChart />
        </>
      )}
      {variant === 'pos' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Bone className="h-11 w-full rounded-2xl" />
            <div className="flex gap-2">
              {[0, 1, 2, 3].map((i) => <Bone key={i} className="h-10 w-24 rounded-full" />)}
            </div>
            <SkeletonCardGrid count={4} cols="grid-cols-1 sm:grid-cols-2" cardClass="h-36" />
          </div>
          <SkeletonForm fields={3} />
        </div>
      )}
      {variant === 'block' && <Bone className="h-[28rem] w-full rounded-3xl" />}
    </SkeletonRegion>
  );
}

/**
 * Cả màn hình khi chưa có khung nào (mở thẳng một trang lazy, đang kiểm tra phiên đăng nhập): một thanh trên giống header
 * + đầu trang + lưới thẻ. Nền đúng màu theo giao diện (như RouteFallback cũ, kế hoạch 66) để không chớp trắng.
 */
export function FullPageSkeleton({ label = 'Đang tải trang…' }) {
  return (
    <SkeletonRegion label={label} className="min-h-screen bg-gray-50 dark:bg-[#030508]">
      <div className="border-b border-slate-200 dark:border-slate-800/80" aria-hidden="true">
        <div className="mx-auto flex h-20 max-w-7xl items-center gap-4 px-5 sm:px-6 lg:h-24">
          <Bone className="h-11 w-11 rounded-2xl" />
          <Bone className="h-6 w-44" />
          <div className="ml-auto flex gap-3">
            <Bone className="h-11 w-11 rounded-xl" />
            <Bone className="hidden h-11 w-28 rounded-xl sm:block" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl space-y-8 px-5 pt-10 sm:px-6" aria-hidden="true">
        <div className="space-y-3">
          <Bone className="h-9 w-64 max-w-full" />
          <Bone className="h-4 w-96 max-w-full" />
        </div>
        <SkeletonCardGrid count={6} />
      </div>
    </SkeletonRegion>
  );
}
