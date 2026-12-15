import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { homePathForRole, isStaff } from '../utils/roles';
import SidebarLayout from '../layouts/SidebarLayout';
import CustomerLayout from '../layouts/CustomerLayout';
import { NotFoundView } from '../pages/NotFound/NotFoundPage';

// Route `*`: nhân viên đang đăng nhập thấy 404 trong khung quản trị (không mất menu), mọi người khác thấy trong khung khách.
export default function NotFoundRoute() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return null;
  if (user && isStaff(user)) {
    return (
      <SidebarLayout>
        <NotFoundView pathname={pathname} staff homePath={homePathForRole(user)} />
      </SidebarLayout>
    );
  }
  return (
    <CustomerLayout>
      <NotFoundView pathname={pathname} />
    </CustomerLayout>
  );
}
