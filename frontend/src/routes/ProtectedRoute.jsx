import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { roleOf, homePathForRole } from '../utils/roles';

import { FullPageSkeleton } from '../components/skeleton/Skeleton';
/**
 * `roles` bỏ trống nghĩa là chỉ cần đăng nhập. Truyền vào thì chặn luôn ở tầng
 * route: sai vai trò sẽ được đưa về đúng trang chủ của mình, thay vì vào rồi mới
 * lãnh 403 từ API và ngồi nhìn màn hình trắng.
 */
export default function ProtectedRoute({ children, roles = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <FullPageSkeleton label="Đang kiểm tra đăng nhập…" />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && !roles.includes(roleOf(user))) {
    return <Navigate to={homePathForRole(user)} replace />;
  }

  return children;
}
