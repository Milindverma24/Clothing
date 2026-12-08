import React from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { ShopProvider, useShop } from './context/ShopContext';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { CompactFooter, Footer } from './components/layout/Footer';
import { CartDrawer } from './components/cart/CartDrawer';
import { AuthModal } from './components/auth/AuthModal';
import { HomePage } from './pages/Home/HomePage';
import { ShopPage } from './pages/Shop/ShopPage';
import { ProductDetailPage } from './pages/Product/ProductDetailPage';
import { CollectionsPage } from './pages/Collections/CollectionsPage';
import { WishlistPage } from './pages/Wishlist/WishlistPage';
import { CheckoutPage } from './pages/Checkout/CheckoutPage';
import { AccountPage } from './pages/Account/AccountPage';
import { SearchPage } from './pages/Search/SearchPage';
import { LoginPage } from './pages/Auth/LoginPage';
import { RegisterPage } from './pages/Auth/RegisterPage';
import { ForgotPasswordPage } from './pages/Auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/Auth/ResetPasswordPage';
import { AdminDashboard } from './pages/Admin/AdminDashboard';
import { AIChatWidget } from './components/AIChatWidget';

const ToastNotification: React.FC = () => {
  const { toastMessage } = useShop();

  // Always mounted so screen readers announce each new message.
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[100] flex justify-center px-4 sm:bottom-6">
      {toastMessage && (
        <div className="max-w-md rounded-full bg-ink px-5 py-3 text-sm text-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] motion-safe:animate-[fade-up_200ms_ease-out]">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

const AppLayout: React.FC = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  // The full footer belongs to the home page; checkout and sign-in stay focused with none;
  // everywhere else gets a slim line with the help links.
  const path = location.pathname;
  const footer =
    path === '/'
      ? 'full'
      : isAdmin || ['/checkout', '/login', '/register', '/forgot-password', '/reset-password'].includes(path)
        ? 'none'
        : 'compact';

  return (
    <div className="flex min-h-screen flex-col justify-between bg-white text-ink antialiased">
      {!isAdmin && <Navbar />}

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage key={location.pathname} />} />
          <Route path="/shop/:gender" element={<ShopPage key={location.pathname} />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/collections/:slug" element={<CollectionsPage key={location.pathname} />} />
          <Route path="/products/:slug" element={<ProductDetailPage key={location.pathname} />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          
          {/* Customer Auth & Account Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/account/*" element={<AccountPage />} />
          <Route path="/profile" element={<AccountPage />} />

          {/* Admin Routes */}
          <Route path="/admin/*" element={<AdminDashboard />} />
        </Routes>
      </div>

      <CartDrawer />
      <AuthModal />
      <ToastNotification />
      {!isAdmin && <AIChatWidget />}

      {footer === 'full' && <Footer />}
      {footer === 'compact' && <CompactFooter />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ShopProvider>
          <Router>
            <AppLayout />
          </Router>
        </ShopProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
