import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useBranch } from '../contexts/BranchContext';
import { useCompetition } from '../features/competition/context/CompetitionContext';
import { showCompetitionMenu } from '../features/competition/lib/featureStatus';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, ExternalIcon, LogoutIcon, MenuIcon, MoonIcon, SunIcon } from '../components/icons';
import { activeGroupKey, isGroupOpen, isItemActive, mobileQuickItems as pickMobileQuick, parseClosedGroups, toggleGroup, visibleGroupsFor } from './adminNav';
import { roleOf } from '../utils/roles';
import ErrorBoundary from '../components/ErrorBoundary';
import AssistantLauncher from '../features/assistant/components/AssistantLauncher';
import { scheduleAdminPrefetch } from '../routes/adminPrefetch';
import BrandMark from '../components/BrandMark';
import { BranchSwitcherPill, MobileBranchBar } from '../components/BranchSelect';
import InboxBell from '../components/inbox/InboxBell';
import useInbox from '../components/inbox/useInbox';

import { AdminPageSkeleton } from '../components/skeleton/Skeleton';
// Fallback cho lúc chờ tải chunk của 1 trang admin — chỉ thay vùng nội dung
// (đặt trong Suspense bọc riêng <Outlet/>), sidebar/header ở ngoài boundary
// nên không biến mất theo. Dùng đúng convention loading text + animate-pulse
// đã có sẵn khắp các trang (vd DashboardPage.jsx, CourtsPage.jsx).
// Kế hoạch 80: khung xương thay dòng chữ "Đang tải trang".
const RouteLoadingFallback = () => <AdminPageSkeleton variant="table" label="Đang tải trang…" />;

const COLLAPSE_KEY = 'admin_sidebar_collapsed';

const GROUPS_KEY = 'admin_nav_groups_closed';

// Menu (nhóm, mục, icon, thanh dưới điện thoại) nằm trong ./adminNav.js — thuần, có test (kế hoạch 80 đợt 1).

/**
 * 1 mục nav — dùng chung cho sidebar mở rộng/sheet mobile ('full'), rail thu
 * gọn ('rail') và bottom-nav mobile ('bottom'), tránh lặp lại y hệt JSX
 * icon/label/active-state ở nhiều chỗ như trước.
 */
function NavLink({ item, active, variant = 'full', onNavigate }) {
  const Icon = item.icon;
  const iconBox = (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
        active
          ? 'bg-emerald-500 text-slate-950'
          : 'text-slate-500 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white'
      }`}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );

  if (variant === 'bottom') {
    return (
      <Link
        to={item.path}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className="group flex min-h-[52px] min-w-[60px] flex-col items-center justify-center gap-0.5 text-center text-[11px] font-semibold"
      >
        {iconBox}
        <span className={active ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-600 dark:text-slate-400'}>
          {item.short || item.label}
        </span>
      </Link>
    );
  }

  // Mục cao 44 px (trước đây 72 px — 19 mục chỉ thấy 5 trên laptop 1366×768).
  const rail = variant === 'rail';
  return (
    <Link
      to={item.path}
      onClick={onNavigate}
      title={rail ? item.label : undefined}
      aria-label={rail ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`group flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
        rail ? 'justify-center px-0' : ''
      } ${
        active
          ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/80 dark:hover:text-white'
      }`}
    >
      {iconBox}
      {!rail && item.label}
    </Link>
  );
}

// `children`: trang 404 trong khu quản trị vẽ thẳng vào khung (không qua route con) — xem routes/NotFoundRoute.jsx.
export default function SidebarLayout({ children }) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin: canSwitchBranch, branches, selectedBranchId, selectBranch } = useBranch() || {};
  const role = roleOf(user);
  // Thi đấu là service riêng, tắt được: tắt thì ẩn mục menu (không bày ra đường dẫn chắc chắn trả 503).
  const competitionEnabled = showCompetitionMenu(useCompetition());

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, String(next));
      } catch {
        // localStorage có thể bị chặn (chế độ ẩn danh) — không đáng để vỡ UI vì việc này
      }
      return next;
    });
  };

  // Lọc theo vai 1 lần, dùng lại cho sidebar, ngăn "Thêm" và thanh dưới.
  const visibleGroups = useMemo(() => visibleGroupsFor(role, competitionEnabled), [role, competitionEnabled]);
  const { quick: mobileQuickItems, overflow: mobileOverflowCount } = useMemo(() => pickMobileQuick(role, visibleGroups), [role, visibleGroups]);

  // Nhóm thu gọn được; nhóm chứa trang đang mở luôn mở. Lưu theo trình duyệt.
  const [closedGroups, setClosedGroups] = useState(() => {
    try {
      return parseClosedGroups(localStorage.getItem(GROUPS_KEY));
    } catch {
      return [];
    }
  });
  const activeKey = activeGroupKey(visibleGroups, location.pathname);
  const onToggleGroup = (key) => {
    setClosedGroups((prev) => {
      const next = toggleGroup(prev, key);
      try {
        localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
      } catch {
        // localStorage bị chặn — chỉ mất phần ghi nhớ
      }
      return next;
    });
  };

  // SidebarLayout giờ là route cha (nested route + Outlet) nên chỉ mount 1
  // lần cho cả phiên làm việc trong khu vực admin, không mount lại mỗi lần
  // chuyển trang — đúng thời điểm để bắt đầu prefetch nền các trang hay dùng.
  useEffect(() => {
    const cancel = scheduleAdminPrefetch();
    return cancel;
  }, []);

  // Sheet mobile đang mở mà user bấm 1 link admin khác trên desktop (đổi
  // kích thước cửa sổ, hiếm nhưng có thể) thì không để sheet kẹt lại mở.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  // Chuông thông báo nhân sự (kế hoạch 44): hỏi lại mỗi 30 giây, khi quay lại tab và sau mỗi lần đổi trang.
  const inbox = useInbox({ enabled: Boolean(user), routeKey: location.pathname });

  const accountBlock = (
    <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/80 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="truncate">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tài khoản</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white truncate">
            {user?.fullName || user?.full_name || user?.username || user?.name || 'Admin User'}
          </p>
        </div>
        <div className="flex items-center gap-2">
        <InboxBell unreadCount={inbox.unreadCount} items={inbox.items} onMarkAllRead={inbox.markAllRead} onNavigate={() => setMobileNavOpen(false)} />
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 transition hover:border-emerald-500/40"
        >
          {theme === 'dark' ? <SunIcon className="h-4 w-4 text-amber-400" /> : <MoonIcon className="h-4 w-4 text-emerald-600" />}
        </button>
        </div>
      </div>
    </div>
  );

  const logoutButton = (
    <button
      type="button"
      onClick={logout}
      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-center text-xs font-bold text-rose-600 dark:text-rose-400 transition hover:bg-rose-500/20 hover:border-rose-500/40"
    >
      <LogoutIcon className="h-4 w-4" />
      Đăng xuất
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070A11] dark:text-slate-100 font-sans selection:bg-emerald-500 selection:text-slate-950">
      {/* Kế hoạch 80: đi bằng phím Tab không phải qua ~19 mục menu mới tới nội dung. */}
      <a href="#noi-dung" className="skip-link">Bỏ qua tới nội dung</a>

      {/* Ambient background glows matching Homepage */}
      <div className="fixed top-0 left-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none z-0 opacity-0 dark:opacity-100"></div>
      <div className="fixed bottom-0 right-0 w-96 h-96 bg-lime-500/10 rounded-full blur-[120px] pointer-events-none z-0 opacity-0 dark:opacity-100"></div>

      {/* h-screen (không phải min-h-screen) là bắt buộc ở đây: aside/main bên
          dưới dùng overflow-y-auto để tự cuộn riêng, nhưng overflow-y-auto
          chỉ có tác dụng khi ancestor bị CHẶN chiều cao thật sự — min-h-screen
          chỉ đặt chiều cao tối thiểu, nội dung dư vẫn đẩy cả trang cao thêm
          thay vì cuộn bên trong, nên danh sách nav dài (11 mục) sẽ đè lên
          khối tài khoản/đăng xuất phía dưới trên màn hình thấp. */}
      <div className="relative z-10 flex h-screen max-w-[1700px] mx-auto overflow-hidden">

        {/* SIDEBAR NAVIGATION */}
        <aside
          aria-label="Menu quản trị"
          className={`hidden md:flex shrink-0 flex-col border-r border-slate-200 bg-white/80 dark:border-slate-800/80 dark:bg-slate-950/70 backdrop-blur-2xl px-5 py-4 transition-[width] duration-200 ${
            collapsed ? 'w-24 px-3' : 'w-64'
          }`}
        >
          <div className={`flex items-center pb-3 ${collapsed ? 'justify-center' : 'justify-between'}`}>
            <Link to="/" className="flex items-center gap-3 group" title={collapsed ? 'Badminton Digital Admin' : undefined}>
              <div className="w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-tr from-emerald-500 to-lime-400 p-0.5 group-hover:scale-105 transition-transform">
                <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                  <BrandMark className="w-5 h-5 text-emerald-400" />
                </div>
              </div>
              {!collapsed && (
                <div>
                  <p className="text-[10px] uppercase font-black tracking-widest text-slate-500 dark:text-slate-400">Badminton</p>
                  {/* Không phải <h1>: mỗi trang chỉ một h1 là tiêu đề của trang (kế hoạch 80). */}
                  <p className="text-lg font-black text-slate-900 dark:text-white tracking-tight">Digital <span className="text-emerald-600 dark:text-emerald-400">Admin</span></p>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                title="Thu gọn menu"
                aria-label="Thu gọn menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 transition"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
            )}
          </div>
          {collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Mở rộng menu"
              aria-label="Mở rộng menu"
              className="mb-4 inline-flex h-9 w-9 items-center justify-center self-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 transition"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          )}

          <nav aria-label="Điều hướng quản trị" className="sidebar-scroll flex-1 min-h-0 overflow-y-auto space-y-1.5 -mx-1 px-1">
            {collapsed
              ? visibleGroups.map((group) => (
                  <div key={group.key} className="space-y-1 border-b border-slate-200 pb-3 last:border-0 dark:border-slate-800/80">
                    {group.items.map((item) => (
                      <NavLink key={item.path} item={item} active={isItemActive(item, location.pathname)} variant="rail" />
                    ))}
                  </div>
                ))
              : visibleGroups.map((group) => {
                  const open = isGroupOpen(group.key, closedGroups, activeKey);
                  const listId = `nav-nhom-${group.key}`;
                  return (
                    <div key={group.key}>
                      <button
                        type="button"
                        onClick={() => onToggleGroup(group.key)}
                        aria-expanded={open}
                        aria-controls={listId}
                        disabled={group.key === activeKey}
                        title={group.key === activeKey ? 'Nhóm đang mở trang hiện tại' : undefined}
                        className="flex min-h-[32px] w-full items-center justify-between rounded-lg px-3 text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 disabled:cursor-default disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:text-slate-200 dark:disabled:hover:text-slate-400"
                      >
                        {group.label}
                        {group.key !== activeKey && (
                          <ChevronDownIcon className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                        )}
                      </button>
                      {open && (
                        <div id={listId} className="mt-0.5 space-y-0.5">
                          {group.items.map((item) => (
                            <NavLink key={item.path} item={item} active={isItemActive(item, location.pathname)} variant="full" />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
          </nav>

          {/* Chân menu một hàng (kế hoạch 80): trước đây hai khối cao chiếm ~130 px của menu. */}
          <div className={`mt-auto flex gap-2 border-t border-slate-200 pt-3 dark:border-slate-800/80 ${collapsed ? 'flex-col items-center' : 'items-center'}`}>
            {!collapsed && (
              <Link to="/" className="flex min-h-[44px] flex-1 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600 dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-300 hover:border-emerald-500/40 transition">
                <span>Trang của khách</span>
                <ExternalIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </Link>
            )}
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 transition hover:bg-rose-500/20 hover:border-rose-500/40"
            >
              <LogoutIcon className="h-5 w-5" />
            </button>
          </div>
        </aside>

        {/* Cột nội dung: (điện thoại) thanh chi nhánh không cuộn + vùng main tự cuộn bên dưới. */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Điện thoại: admin đổi chi nhánh ở thanh luôn hiện trên cùng (kế hoạch 71 · E1). Thanh nằm ngoài
              vùng cuộn nên không che phần tử sticky nào của trang. */}
          {canSwitchBranch && (
            <MobileBranchBar branches={branches} value={selectedBranchId} onSelect={selectBranch} />
          )}

          {/* MAIN CONTENT AREA */}
          <main id="noi-dung" tabIndex={-1} className="content-scroll flex-1 min-w-0 min-h-0 overflow-y-auto p-5 pb-28 outline-none md:pb-10 md:p-8">
            {/* Chi nhánh + tài khoản dời từ chân sidebar lên đây — góc trên
                bên phải luôn thấy được bất kể sidebar đang thu gọn hay không.
                Từng đổi sang position:absolute để nằm cùng hàng với tiêu đề
                trang, nhưng user xem thực tế rồi chọn giữ lại kiểu tách hàng
                riêng như này — dễ nhìn hơn, không đè lên tiêu đề trang nào có
                hàng tiêu đề dài. Chỉ hiện ở desktop: trên điện thoại chi nhánh
                nằm ở MobileBranchBar phía trên, tài khoản trong ngăn "Thêm". */}
            <div className="mb-4 hidden md:flex flex-wrap items-center justify-end gap-3">
              {canSwitchBranch && (
                <BranchSwitcherPill branches={branches} value={selectedBranchId} onSelect={selectBranch} />
              )}
              {accountBlock}
            </div>
            <ErrorBoundary fullScreen={false}>
              <Suspense fallback={<RouteLoadingFallback />}>
                {children ?? <Outlet />}
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
        {/* Trợ lý vận hành (kế hoạch 77): nút nổi, chỉ hiện khi trợ lý đã bật; khung chat tải riêng khi mở.
            Nút đặt TRONG khối z-10 này (cùng ngữ cảnh xếp lớp với các hộp thoại của trang) để hộp thoại z-50 của trang che
            được nút — đặt ở body thì nút nổi đè lên nền tối của hộp thoại. Khung chat thì dựng ở body (Portal) để phủ cả thanh
            điều hướng dưới trên điện thoại. */}
        <AssistantLauncher user={user} role={role} />
      </div>

      {/* Thanh dưới trên điện thoại: các mục chọn sẵn theo vai (adminNav.MOBILE_QUICK) + "Thêm" mở menu đầy đủ. */}
      <nav aria-label="Điều hướng nhanh" className="fixed inset-x-0 bottom-0 z-40 block md:hidden border-t border-slate-200 bg-white/95 dark:border-slate-800/90 dark:bg-slate-950/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center justify-around px-2 py-1.5">
          {mobileQuickItems.map((item) => (
            <NavLink key={item.path} item={item} active={isItemActive(item, location.pathname)} variant="bottom" />
          ))}
          {mobileOverflowCount > 0 && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={mobileNavOpen}
              className="group flex min-h-[52px] min-w-[60px] flex-col items-center justify-center gap-0.5 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg">
                <MenuIcon className="h-[18px] w-[18px]" />
              </span>
              Thêm
            </button>
          )}
        </div>
      </nav>

      {/* MOBILE FULL NAV SHEET */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:hidden" role="dialog" aria-modal="true" aria-label="Menu" onKeyDown={(e) => { if (e.key === 'Escape') setMobileNavOpen(false); }}>
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-full max-h-[80vh] overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 p-6 pb-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">Menu</h2>
              <button
                type="button"
                autoFocus
                onClick={() => setMobileNavOpen(false)}
                aria-label="Đóng menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5">
              {visibleGroups.map((group) => (
                <div key={group.key} className="space-y-0.5">
                  <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {group.label}
                  </p>
                  {group.items.map((item) => (
                    <NavLink
                      key={item.path}
                      item={item}
                      active={isItemActive(item, location.pathname)}
                      variant="full"
                      onNavigate={() => setMobileNavOpen(false)}
                    />
                  ))}
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-3 border-t border-slate-200 dark:border-slate-800 pt-6">
              {accountBlock}
              {logoutButton}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
