/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { StoreDataProvider } from './contexts/StoreDataContext';

// Public Pages
import { LandingPage } from './pages/public/LandingPage';
import {
  FeaturesPage,
  PricingPage,
  PluginsPage,
  AboutPage,
  ContactPage,
  FaqPage,
  PrivacyPage,
  TermsPage,
} from './pages/public/PublicSubPages';
import { LoginPage, RegisterPage, StoreOnboardingModal } from './pages/public/AuthPages';
import { PublicStorefrontPage } from './pages/shop/PublicStorefrontPage';

// Dashboard Layout & Pages
import { DashboardLayout } from './components/DashboardLayout';
import { OverviewPage } from './pages/dashboard/OverviewPage';
import { OrdersPage } from './pages/dashboard/OrdersPage';
import { NewOrderPage } from './pages/dashboard/NewOrderPage';
import { ConfirmationDeskPage } from './pages/dashboard/ConfirmationDeskPage';
import { DeliveryCourierPage } from './pages/dashboard/DeliveryCourierPage';
import { CourierSettingsPage } from './pages/dashboard/CourierSettingsPage';
import { ProductsInventoryPage } from './pages/dashboard/ProductsInventoryPage';
import { ProductDetailPage } from './pages/dashboard/ProductDetailPage';
import { CustomersPage } from './pages/dashboard/CustomersPage';
import { AccountingPage } from './pages/dashboard/AccountingPage';
import { PosPage } from './pages/dashboard/PosPage';
import { DarazPage } from './pages/dashboard/DarazPage';
import { InboxPage } from './pages/dashboard/InboxPage';
import { OnlineShopPage, MarketingPage } from './pages/dashboard/MarketingShopPage';
import { TeamPage, ReportsPage } from './pages/dashboard/TeamReportsPage';
import {
  DeveloperPage,
  SettingsPage,
  SubscriptionPage,
  SupportPage,
} from './pages/dashboard/SystemSettingsPage';
import {
  TeamWorkPage,
  AutoCallPage,
  CallLogPage,
  CallReportPage,
  OrderProtectionPage,
  FraudReportPage,
} from './pages/dashboard/OrderOpsPages';
import {
  CreditsPage,
  ActivityLogPage,
  InvoicesPage,
  DepositPage,
  WalletTransactionsPage,
} from './pages/dashboard/BillingActivityPages';

// Super Admin
import { SuperAdminPage } from './pages/admin/SuperAdminPage';

import { getMemberCapabilities, MemberCapabilities } from './lib/permissions';

const ProtectedDashboardRoute: React.FC<{ children: React.ReactNode; isAdminRoute?: boolean }> = ({
  children,
  isAdminRoute = false,
}) => {
  const {
    user,
    authReady,
    hasVerifiedAccess,
    staffBlockedReason,
    loadingStore,
    needsStoreOnboarding,
    isSuperAdmin,
    authError,
    retryAuth,
    logout,
  } = useAuth();

  if (!authReady || loadingStore) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center text-sm text-slate-500">
        ড্যাশবোর্ড প্রস্তুত হচ্ছে...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!hasVerifiedAccess) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-[#172033]">ইমেইল ভেরিফিকেশন প্রয়োজন</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            নিরাপত্তার জন্য আপনার ইমেইল ({user.email}) ভেরিফাই করুন। আপনার ইনবক্স বা স্প্যাম ফোল্ডার চেক করে লিংকে ক্লিক করুন অথবা Google দিয়ে সাইন-ইন করুন।
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              ভেরিফাই হয়েছে, রিফ্রেশ করুন
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 border border-[#E5E7EB] text-xs font-semibold rounded-lg"
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (staffBlockedReason && !(isAdminRoute && isSuperAdmin)) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-[#172033]">অ্যাক্সেস সীমাবদ্ধ</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{staffBlockedReason}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              লগআউট করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authError && !(isAdminRoute && isSuperAdmin)) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-[#172033]">ডাটাবেস সংযোগে সমস্যা</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{authError}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void retryAuth()}
              className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              আবার চেষ্টা করুন
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 border border-[#E5E7EB] text-xs font-semibold rounded-lg"
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (needsStoreOnboarding && !(isAdminRoute && isSuperAdmin)) {
    return <StoreOnboardingModal />;
  }

  return <>{children}</>;
};

const PermissionRoute: React.FC<{
  check: (caps: MemberCapabilities) => boolean;
  children: React.ReactNode;
}> = ({ check, children }) => {
  const { currentMember, activeStore, user } = useAuth();
  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);

  if (!check(caps)) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center max-w-lg mx-auto my-8 space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-lg font-bold">
          !
        </div>
        <h2 className="text-base font-bold text-[#172033]">এই পেজে প্রবেশের অনুমতি নেই</h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          আপনার বর্তমান পদবি (<span className="font-semibold text-[#172033]">{caps.roleLabel}</span>)-এর জন্য এই সেকশনটি অনুমোদিত নয়। প্রয়োজনে দোকানের মালিককে পারমিশন আপডেট করতে বলুন।
        </p>
        <div className="pt-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
          >
            ড্যাশবোর্ডে ফিরে যান
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <StoreDataProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/features" element={<FeaturesPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/plugins" element={<PluginsPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                {/* Public Merchant Storefront */}
                <Route path="/shop/:slug" element={<PublicStorefrontPage />} />

                {/* Merchant & Staff Protected Dashboard */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedDashboardRoute>
                      <DashboardLayout />
                    </ProtectedDashboardRoute>
                  }
                >
                  <Route index element={<OverviewPage />} />
                  <Route path="orders" element={<PermissionRoute check={(c) => c.canManageOrders}><OrdersPage /></PermissionRoute>} />
                  <Route path="orders/new" element={<PermissionRoute check={(c) => c.canManageOrders}><NewOrderPage /></PermissionRoute>} />
                  <Route path="orders/team-work" element={<PermissionRoute check={(c) => c.canManageOrders || c.canManageTeam}><TeamWorkPage /></PermissionRoute>} />
                  <Route path="orders/auto-call" element={<PermissionRoute check={(c) => c.canManageOrders}><AutoCallPage /></PermissionRoute>} />
                  <Route path="orders/call-log" element={<PermissionRoute check={(c) => c.canManageOrders}><CallLogPage /></PermissionRoute>} />
                  <Route path="orders/call-report" element={<PermissionRoute check={(c) => c.canManageOrders}><CallReportPage /></PermissionRoute>} />
                  <Route path="orders/protection" element={<PermissionRoute check={(c) => c.canManageOrders}><OrderProtectionPage /></PermissionRoute>} />
                  <Route path="orders/fraud-report" element={<PermissionRoute check={(c) => c.canManageOrders}><FraudReportPage /></PermissionRoute>} />
                  <Route path="confirmation-desk" element={<PermissionRoute check={(c) => c.canManageOrders}><ConfirmationDeskPage /></PermissionRoute>} />
                  <Route path="inbox" element={<PermissionRoute check={(c) => c.canManageOrders}><InboxPage /></PermissionRoute>} />
                  <Route path="delivery" element={<PermissionRoute check={(c) => c.canManageCourier}><DeliveryCourierPage key="delivery" initialSection="delivery" /></PermissionRoute>} />
                  <Route path="returns" element={<PermissionRoute check={(c) => c.canManageCourier}><DeliveryCourierPage key="returns" initialSection="returns" /></PermissionRoute>} />
                  <Route path="courier-accounts" element={<PermissionRoute check={(c) => c.canManageCourier && c.canViewFinancials}><DeliveryCourierPage key="accounts" initialSection="accounts" /></PermissionRoute>} />
                  <Route path="courier-settings" element={<PermissionRoute check={(c) => c.canAccessCourierSettings}><CourierSettingsPage /></PermissionRoute>} />
                  <Route path="products" element={<PermissionRoute check={(c) => c.canManageInventory}><ProductsInventoryPage /></PermissionRoute>} />
                  <Route path="products/:id" element={<PermissionRoute check={(c) => c.canManageInventory}><ProductDetailPage /></PermissionRoute>} />
                  <Route path="customers" element={<PermissionRoute check={(c) => c.canManageOrders}><CustomersPage /></PermissionRoute>} />
                  <Route path="accounting" element={<PermissionRoute check={(c) => c.canViewFinancials}><AccountingPage /></PermissionRoute>} />
                  <Route path="pos" element={<PermissionRoute check={(c) => c.canAccessPos}><PosPage /></PermissionRoute>} />
                  <Route path="daraz" element={<PermissionRoute check={(c) => c.canManageOrders}><DarazPage /></PermissionRoute>} />
                  <Route path="online-shop" element={<PermissionRoute check={(c) => c.canAccessOnlineShop}><OnlineShopPage /></PermissionRoute>} />
                  <Route path="marketing" element={<PermissionRoute check={(c) => c.canAccessMarketing}><MarketingPage /></PermissionRoute>} />
                  <Route path="credits" element={<PermissionRoute check={(c) => c.canAccessBilling}><CreditsPage /></PermissionRoute>} />
                  <Route path="team" element={<PermissionRoute check={(c) => c.canManageTeam}><TeamPage /></PermissionRoute>} />
                  <Route path="reports" element={<PermissionRoute check={(c) => c.canAccessReports}><ReportsPage /></PermissionRoute>} />
                  <Route path="activity-log" element={<PermissionRoute check={(c) => c.isOwner || c.canManageTeam}><ActivityLogPage /></PermissionRoute>} />
                  <Route path="invoices" element={<PermissionRoute check={(c) => c.canAccessBilling}><InvoicesPage /></PermissionRoute>} />
                  <Route path="deposit" element={<PermissionRoute check={(c) => c.isOwner}><DepositPage /></PermissionRoute>} />
                  <Route path="wallet-transactions" element={<PermissionRoute check={(c) => c.canAccessBilling}><WalletTransactionsPage /></PermissionRoute>} />
                  <Route path="developer" element={<PermissionRoute check={(c) => c.isOwner}><DeveloperPage /></PermissionRoute>} />
                  <Route path="settings" element={<PermissionRoute check={(c) => c.canAccessStoreSettings}><SettingsPage /></PermissionRoute>} />
                  <Route path="subscription" element={<PermissionRoute check={(c) => c.isOwner}><SubscriptionPage /></PermissionRoute>} />
                  <Route path="support" element={<SupportPage />} />
                </Route>

                {/* Super Admin Console */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedDashboardRoute isAdminRoute>
                      <SuperAdminPage />
                    </ProtectedDashboardRoute>
                  }
                />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </StoreDataProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
