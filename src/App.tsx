
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { OfflineBanner } from './components/OfflineBanner';
import { SearchModal } from './components/SearchModal';
import { StoreProvider, useStore } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { CartPage } from './pages/CartPage';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { OrderDetailsPage } from './pages/OrderDetailsPage';
import { PaymentCallbackPage } from './pages/PaymentCallbackPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { WishlistPage } from './pages/WishlistPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';

function AppRouter() {
  const { currentPath, adminToken, toast } = useStore();
  const { i18n } = useTranslation();

  const pathname = currentPath.split('?')[0];
  const isAdminRoute = pathname.startsWith('/admin');

  useEffect(() => {
    const isArabic = !isAdminRoute && i18n.language.startsWith('ar');

    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
    document.documentElement.lang = isAdminRoute
      ? 'en'
      : isArabic
        ? 'ar'
        : 'en';
  }, [isAdminRoute, i18n.language]);

  const renderPage = () => {
    if (pathname === '/admin/login') {
      return <AdminLoginPage />;
    }

    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return adminToken ? <AdminDashboardPage /> : <AdminLoginPage />;
    }

    if (pathname === '/' || pathname === '') {
      return <HomePage />;
    }

    if (pathname === '/perfumes') {
      return <CatalogPage />;
    }

    if (pathname.startsWith('/perfume/')) {
      const slug = decodeURIComponent(pathname.slice('/perfume/'.length));
      return <ProductDetailPage slug={slug} />;
    }

    if (pathname === '/cart') {
      return <CartPage />;
    }

    if (pathname === '/checkout') {
      return <CheckoutPage />;
    }

    if (pathname === '/payment/callback') {
      return <PaymentCallbackPage />;
    }

    if (pathname.startsWith('/order/')) {
      const orderNumber = decodeURIComponent(pathname.slice('/order/'.length));
      return <OrderDetailsPage orderNumber={orderNumber} />;
    }

    if (pathname === '/account') {
      return <AccountPage />;
    }

    if (pathname === '/wishlist') {
      return <WishlistPage />;
    }

    return <HomePage />;
  };

  return (
    <>
      {isAdminRoute ? (
        renderPage()
      ) : (
        <div
          dir={i18n.language.startsWith('ar') ? 'rtl' : 'ltr'}
          className="min-h-[100dvh] flex flex-col bg-[#F5F0E8] text-[#211D19]"
        >
          <Navbar />
          <main className="flex-1 min-w-0">{renderPage()}</main>
          <Footer />
          <CartDrawer />
          <SearchModal />
        </div>
      )}

      <OfflineBanner />

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto sm:max-w-sm pb-safe z-50 px-5 py-3 text-xs tracking-[0.06em] shadow-xl border ${
            toast.type === 'error'
              ? 'bg-[#991B1B] text-white border-red-800'
              : 'bg-[#211D19] text-[#F5F0E8] border-[#C6A15B]/60'
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
