import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import SidebarLayout from '../layouts/SidebarLayout';
import { lazyPage } from './lazyPage';
import RouteProgressBar from './RouteProgressBar';
import DocumentTitle from './DocumentTitle';
import NotFoundRoute from './NotFoundRoute';
// Home + Login là 2 điểm vào đầu tiên của phần lớn người dùng (khách xem
// trang chủ, nhân viên đăng nhập) — giữ static import để không có vòng
// loading thừa trên đường dẫn phổ biến nhất. 12 trang còn lại lazy-load theo
// route, đặc biệt các trang chỉ admin/branch_manager mới vào được.
import HomePage from '../pages/Home/HomePage';
import LoginPage from '../pages/Login/LoginPage';
import { STAFF_ROLES } from '../utils/roles';
import { competitionStaffRoutes, competitionCustomerRoutes, competitionPublicRoutes } from '../features/competition/routes';

const RegisterPage = lazyPage(() => import('../pages/Login/RegisterPage'));
const ForgotPasswordPage = lazyPage(() => import('../pages/Login/ForgotPasswordPage'));
const ResetPasswordPage = lazyPage(() => import('../pages/Login/ResetPasswordPage'));
const DashboardPage = lazyPage(() => import('../pages/Dashboard/DashboardPage'));
const CourtsPage = lazyPage(() => import('../pages/Courts/CourtsPage'));
const CourtLayoutPage = lazyPage(() => import('../pages/Courts/CourtLayoutPage'));
const BookingsPage = lazyPage(() => import('../pages/Bookings/BookingsPage'));
const AccessoriesPage = lazyPage(() => import('../pages/Accessories/AccessoriesPage'));
const RetailPage = lazyPage(() => import('../pages/Retail/RetailPage'));
const CustomersPage = lazyPage(() => import('../pages/Customers/CustomersPage'));
const EmployeesPage = lazyPage(() => import('../pages/Employees/EmployeesPage'));
const ReportsPage = lazyPage(() => import('../pages/Reports/ReportsPage'));
const SettingsPage = lazyPage(() => import('../pages/Settings/SettingsPage'));
const HistoryPage = lazyPage(() => import('../pages/History/HistoryPage'));
const ActivityLogPage = lazyPage(() => import('../pages/ActivityLog/ActivityLogPage'));
const AuditPage = lazyPage(() => import('../pages/Audit/AuditPage'));
const InboxPage = lazyPage(() => import('../pages/Inbox/InboxPage'));
const MyBookingsPage = lazyPage(() => import('../pages/MyBookings/MyBookingsPage'));
const NotificationsPage = lazyPage(() => import('../pages/Notifications/NotificationsPage'));
const AccountPage = lazyPage(() => import('../pages/Account/AccountPage'));
const ShopPage = lazyPage(() => import('../pages/Shop/ShopPage'));
const BookingPage = lazyPage(() => import('../pages/Booking/BookingPage'));
const ProductDetailPage = lazyPage(() => import('../pages/Shop/ProductDetailPage'));
const CartPage = lazyPage(() => import('../pages/Cart/CartPage'));
const CheckoutPage = lazyPage(() => import('../pages/Cart/CheckoutPage'));
const OrdersPage = lazyPage(() => import('../pages/Orders/OrdersPage'));
const OrderDetailPage = lazyPage(() => import('../pages/Orders/OrderDetailPage'));
const VnpayReturnPage = lazyPage(() => import('../pages/Orders/VnpayReturnPage'));

// Chỉ còn hiện khi mở THẲNG một trang lazy (không có trang cũ để giữ lại — xem `future.v7_startTransition` bên dưới);
// phủ cả màn hình bằng đúng màu nền theo theme thay vì một dòng chữ trên body sáng (kế hoạch 66, lớp C).
const RouteFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-gray-50 text-slate-500 dark:bg-[#030508] dark:text-slate-400">
    ⏳ Đang tải trang...
  </div>
);

export default function AppRoutes() {
  // v7_startTransition (kế hoạch 66): mỗi lần chuyển trang chạy trong React.startTransition, nên khi mã trang mới còn
  // đang tải, React GIỮ trang cũ trên màn hình thay vì thay cả màn hình bằng RouteFallback (trước đây là một khoảng
  // trắng mất cả header ở phía khách). Đừng tắt cờ này; react-router 7 bật mặc định.
  // v7_relativeSplatPath (kế hoạch 80): hết cảnh báo trên console; route `*` duy nhất (404) chỉ dùng link tuyệt đối.
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <RouteProgressBar />
      <DocumentTitle />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public Homepage Landing Page for Badminton Digital */}
          <Route path="/" element={<HomePage />} />
          {/* Kệ hàng phụ kiện mở cho cả khách chưa đăng nhập — xem giá trước khi tới quán.
              Giỏ hàng cũng công khai: chặn đăng nhập ở bước đặt đơn là đủ, bắt đăng nhập
              từ lúc bỏ hàng vào giỏ chỉ tổ đuổi khách đi. */}
          <Route path="/shop" element={<ShopPage />} />
          {/* Đặt sân: trang công khai, mới có khung cơ bản (kế hoạch 28). */}
          <Route path="/dat-san" element={<BookingPage />} />
          <Route path="/shop/:id" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />

          {/* Auth Route */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {competitionPublicRoutes}

          {/* Trang của khách hàng */}
          {competitionCustomerRoutes}
          <Route path="/my-bookings" element={<ProtectedRoute roles={['customer']}><MyBookingsPage /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute roles={['customer']}><NotificationsPage /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute roles={['customer']}><AccountPage /></ProtectedRoute>} />
          <Route path="/checkout" element={<ProtectedRoute roles={['customer']}><CheckoutPage /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute roles={['customer']}><OrdersPage /></ProtectedRoute>} />
          <Route path="/orders/:id" element={<ProtectedRoute roles={['customer']}><OrderDetailPage /></ProtectedRoute>} />
          {/* VNPay đưa khách quay về đây (VNPAY_RETURN_URL = <domain>/thanh-toan/vnpay); công khai vì chỉ hiển thị kết quả đã ký */}
          <Route path="/thanh-toan/vnpay" element={<VnpayReturnPage />} />

          {/* Bàn làm việc của nhân viên & quản trị — nested route dùng chung 1
              SidebarLayout (render <Outlet/> nội bộ) thay vì mỗi route tự
              dựng lại sidebar/header riêng. Nhờ vậy SidebarLayout chỉ mount 1
              lần cho cả phiên làm việc trong khu vực admin — không unmount/
              mount lại (và không mất prefetch đã lên lịch) mỗi lần chuyển
              trang, đồng thời Suspense bên trong SidebarLayout chỉ thay vùng
              nội dung, sidebar/header không biến mất lúc chờ tải chunk.
              Phân quyền giữ lồng theo đúng tập con cũ: STAFF_ROLES bọc ngoài
              cùng (chặn khách hàng trước khi sidebar admin kịp render) →
              admin/branch_manager → admin, không đổi vai trò nào so với
              trước. */}
          <Route element={<ProtectedRoute roles={STAFF_ROLES}><SidebarLayout /></ProtectedRoute>}>
            <Route path="/courts" element={<CourtsPage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/accessories" element={<AccessoriesPage />} />
            <Route path="/retail" element={<RetailPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/inbox" element={<InboxPage />} />
            {competitionStaffRoutes}

            <Route element={<ProtectedRoute roles={['admin', 'branch_manager']}><Outlet /></ProtectedRoute>}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/courts/layout" element={<CourtLayoutPage />} />
              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/activity-log" element={<ActivityLogPage />} />

              <Route element={<ProtectedRoute roles={['admin']}><Outlet /></ProtectedRoute>}>
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/audit" element={<AuditPage />} />
              </Route>
            </Route>
          </Route>

          {/* Đường dẫn lạ: trang 404 thật (kế hoạch 80), không còn lặng lẽ về trang chủ. */}
          <Route path="*" element={<NotFoundRoute />} />
        </Routes>
      </Suspense>
    </Router>
  );
}
