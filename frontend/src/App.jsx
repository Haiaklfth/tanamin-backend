import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';

import LandingPage from './pages/public/LandingPage';
import RegisterPage from './pages/public/RegisterPage';
import LoginPage from './pages/public/LoginPage';
import CatalogPage from './pages/public/CatalogPage';
import ProductDetailPage from './pages/public/ProductDetailPage';
import TermsPage from './pages/public/TermsPage';
import PrivacyPage from './pages/public/PrivacyPage';

import CustomerDashboard from './pages/customer/CustomerDashboard';
import CheckoutPage from './pages/customer/CheckoutPage';
import OrderHistoryPage from './pages/customer/OrderHistoryPage';
import CustomerProfile from './pages/customer/CustomerProfile';

import FarmerDashboard from './pages/farmer/FarmerDashboard';
import FarmerProducts from './pages/farmer/FarmerProducts';
import FarmerOrders from './pages/farmer/FarmerOrders';
import FarmerProgress from './pages/farmer/FarmerProgress';
import FarmerProfile from './pages/farmer/FarmerProfile';

import AdminDashboard from './pages/admin/AdminDashboard';
import AdminApproval from './pages/admin/AdminApproval';
import AdminPaymentVerify from './pages/admin/AdminPaymentVerify';
import AdminPayout from './pages/admin/AdminPayout';
import UnauthorizedPage from './pages/UnauthorizedPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/katalog" element={<CatalogPage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/produk/:id" element={<ProductDetailPage />} />
            <Route path="/syarat-ketentuan" element={<TermsPage />} />
            <Route path="/kebijakan-privasi" element={<PrivacyPage />} />

            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
              <Route path="/dashboard" element={<CustomerDashboard />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/orders" element={<OrderHistoryPage />} />
              <Route path="/profile" element={<CustomerProfile />} />
              <Route
                path="/dashboard/customer"
                element={<Navigate to="/dashboard" replace />}
              />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['FARMER']} />}>
              <Route path="/farmer/dashboard" element={<FarmerDashboard />} />
              <Route path="/farmer/products" element={<FarmerProducts />} />
              <Route path="/farmer/orders" element={<FarmerOrders />} />
              <Route path="/farmer/progress" element={<FarmerProgress />} />
              <Route path="/farmer/profile" element={<FarmerProfile />} />
              <Route
                path="/dashboard/farmer"
                element={<Navigate to="/farmer/dashboard" replace />}
              />
            </Route>

            <Route
              element={
                <ProtectedRoute allowedRoles={['ADMIN']} redirectOnMismatch />
              }
            >
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/admin/approvals" element={<AdminApproval />} />
              <Route path="/admin/payments" element={<AdminPaymentVerify />} />
              <Route path="/admin/payouts" element={<AdminPayout />} />
              <Route
                path="/dashboard/admin"
                element={<Navigate to="/admin/dashboard" replace />}
              />
            </Route>

            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
