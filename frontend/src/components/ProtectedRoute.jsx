import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../utils/productHelpers';

export function ProtectedRoute({
  allowedRoles = [],
  redirectOnMismatch = false,
  children,
}) {
  const { isAuthenticated, isInitializing, user } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-[#F7F4EE]">
        <Loader2 className="h-8 w-8 animate-spin text-[#1E4D2B]" />
        <p className="text-sm font-medium text-[#5A655D]">Memverifikasi sesi Anda...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    if (redirectOnMismatch) {
      return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
    }
    return <Navigate to="/unauthorized" state={{ requiredRoles: allowedRoles }} replace />;
  }

  return children ?? <Outlet />;
}

export function GuestRoute({ children }) {
  const { isAuthenticated, isInitializing, user } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-[#F7F4EE]">
        <Loader2 className="h-8 w-8 animate-spin text-[#1E4D2B]" />
        <p className="text-sm font-medium text-[#5A655D]">Memuat aplikasi TANAMIN...</p>
      </div>
    );
  }

  if (isAuthenticated && user?.role) {
    return <Navigate to={getRoleDashboardPath(user.role)} replace />;
  }

  return children ?? <Outlet />;
}
