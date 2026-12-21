import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  MessageSquare,
  Truck,
  RotateCcw,
  Wallet,
  Package,
  Users,
  Calculator,
  Store,
  Globe,
  Megaphone,
  UserCheck,
  BarChart3,
  Code2,
  Settings,
  CreditCard,
  Headphones,
  ShieldAlert,
  PhoneCall,
  Plus,
  Sparkles,
  Bell,
  Search,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  PlaySquare,
  Menu,
  X,
  History,
  FileText,
  ArrowLeftRight,
  Coins,
  ShoppingBag,
  User,
  Smartphone,
  Download,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useStoreData } from '../contexts/StoreDataContext';
import { useToast } from '../contexts/ToastContext';
import { AloAiDrawer } from './AloAiDrawer';
import { formatBDT } from '../lib/formatters';
import { getMemberCapabilities } from '../lib/permissions';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const DashboardLayout: React.FC = () => {
  const { activeStore, stores, switchStore, currentMember, user, isSuperAdmin, logout } = useAuth();
  const { orders, products } = useStoreData();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [quickMenu, setQuickMenu] = useState(false);
  const [notifMenu, setNotifMenu] = useState(false);
  const [creditsMenu, setCreditsMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);
  const [storeMenu, setStoreMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  React.useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    setProfileMenu(false);
    if (installPrompt) {
      await installPrompt.prompt();
      setInstallPrompt(null);
    } else {
      showToast('ব্রাউজারের মেনু থেকে "Install app" বা "Add to Home Screen" সিলেক্ট করুন।', 'info');
    }
  };

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    orders: true,
    ordersMore: false,
    delivery: false,
    returns: false,
    courierAcc: false,
    products: false,
    productsMore: false,
    accounting: false,
    pos: false,
    onlineShop: false,
    credits: false,
    reports: false,
  });

  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const {
    isOwner,
    roleLabel,
    canManageOrders,
    canManageCourier,
    canManageInventory,
    canViewFinancials,
    canManageTeam,
    canAccessPos,
    canAccessMarketing,
    canAccessOnlineShop,
    canAccessCourierSettings,
    canAccessReports,
    canAccessStoreSettings,
    canAccessBilling,
  } = caps;

  const pendingOrdersCount = canManageOrders ? orders.filter((o) => o.status === 'Pending').length : 0;
  const confirmedCount = canManageOrders ? orders.filter((o) => o.status === 'Confirmed').length : 0;
  const lowStockCount = canManageInventory
    ? products.filter((p) => p.stockQty <= (p.lowStockAlert || 5)).length
    : 0;
  const unreadNotifs = (pendingOrdersCount > 0 ? 1 : 0) + (lowStockCount > 0 ? 1 : 0);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const pageTitle = (() => {
    const p = location.pathname;
    if (p.includes('/orders/new')) return 'নতুন অর্ডার';
    if (p.includes('/orders/team-work')) return 'টিমের কাজ';
    if (p.includes('/orders/auto-call')) return 'অটো কল সেটিংস';
    if (p.includes('/orders/call-log')) return 'কল লগ';
    if (p.includes('/orders/call-report')) return 'কলের রিপোর্ট';
    if (p.includes('/orders/protection')) return 'অর্ডার সুরক্ষা';
    if (p.includes('/orders/fraud-report')) return 'আমার ফ্রড রিপোর্ট';
    if (p.includes('/orders')) return 'অর্ডার';
    if (p.includes('/confirmation-desk')) return 'কনফার্মেশন ডেস্ক';
    if (p.includes('/inbox')) return 'ইনবক্স';
    if (p.includes('/delivery')) return 'ডেলিভারি';
    if (p.includes('/returns')) return 'ফেরত';
    if (p.includes('/courier-settings')) return 'কুরিয়ার সেটিংস';
    if (p.includes('/courier-accounts')) return 'কুরিয়ার হিসাব';
    if (p.includes('/products/')) return 'প্রোডাক্টের বিস্তারিত';
    if (p.includes('/products')) return 'প্রোডাক্ট ম্যানেজমেন্ট';
    if (p.includes('/customers')) return 'কাস্টমার';
    if (p.includes('/accounting')) return 'টাকার হিসাব';
    if (p.includes('/pos')) return 'দোকানে বিক্রি (POS)';
    if (p.includes('/daraz')) return 'দারাজ';
    if (p.includes('/online-shop')) return 'অনলাইন দোকান';
    if (p.includes('/marketing')) return 'মার্কেটিং ও কুপন';
    if (p.includes('/credits')) return 'ক্রেডিট ও ব্যালেন্স';
    if (p.includes('/team')) return 'স্টাফ';
    if (p.includes('/reports')) return 'রিপোর্ট';
    if (p.includes('/activity-log')) return 'অ্যাক্টিভিটি লগ';
    if (p.includes('/invoices')) return 'ইনভয়েস';
    if (p.includes('/deposit')) return 'ডিপোজিট';
    if (p.includes('/wallet-transactions')) return 'লেনদেন';
    if (p.includes('/developer')) return 'ডেভেলপার';
    if (p.includes('/settings')) {
      const sec = new URLSearchParams(location.search).get('section');
      if (sec === 'stores') return 'দোকানসমূহ';
      if (sec === 'features') return 'ফিচার';
      if (sec === 'confirmation') return 'কনফার্মেশন সেটিংস';
      if (sec === 'sms') return 'এসএমএস সেটিংস';
      if (sec === 'integrations') return 'সংযোগ';
      return 'সেটিংস';
    }
    if (p.includes('/subscription')) return 'সাবস্ক্রিপশন';
    if (p.includes('/support')) return 'সাপোর্ট ও গাইড';
    return 'ড্যাশবোর্ড';
  })();

  const isBillingView =
    location.pathname.includes('/invoices') ||
    location.pathname.includes('/deposit') ||
    location.pathname.includes('/wallet-transactions') ||
    location.pathname.includes('/credits');

  const searchResults = globalQuery.trim()
    ? orders
        .filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(globalQuery.toLowerCase()) ||
            o.customerName.toLowerCase().includes(globalQuery.toLowerCase()) ||
            o.customerPhone.includes(globalQuery)
        )
        .slice(0, 6)
    : [];

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
      isActive ? 'bg-[#07865F] text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  const subLinkClass = (activeCheck: boolean) =>
    `flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap ${
      activeCheck ? 'bg-white/10 text-white font-semibold' : 'text-slate-400 hover:text-white hover:bg-white/5'
    }`;

  const currentFullUrl = `${location.pathname}${location.search}`;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#101A2E] text-white select-none">
      {/* Sidebar Brand */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link to="/dashboard" onClick={() => setMobileDrawer(false)}>
          <BrandLogo variant="light" compact={collapsed} />
        </Link>
        <button
          type="button"
          onClick={() => setMobileDrawer(false)}
          className="lg:hidden text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Store Switcher + Settings Gear */}
      {!collapsed && (
        <div className="px-3 py-2.5 border-b border-white/10 relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStoreMenu(!storeMenu)}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {activeStore?.logoUrl ? (
                <img
                  src={activeStore.logoUrl}
                  alt={activeStore.name}
                  className="w-6 h-6 rounded-md object-cover bg-white shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-md bg-[#07865F] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {activeStore?.name?.charAt(0).toUpperCase() || 'S'}
                </span>
              )}
              <span className="text-xs font-semibold truncate">{activeStore?.name || 'দোকান'}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
          {isOwner && (
            <Link
              to="/dashboard/settings"
              onClick={() => setMobileDrawer(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 shrink-0"
              title="দোকানের সেটিংস"
            >
              <Settings className="w-4 h-4" />
            </Link>
          )}
          {storeMenu && stores.length > 0 && (
            <div className="absolute left-3 right-3 top-12 bg-[#182540] border border-white/10 rounded-lg p-1.5 z-30 shadow-xl">
              {stores.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    switchStore(s.id);
                    setStoreMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center gap-2 ${
                    s.id === activeStore?.id ? 'bg-[#07865F] text-white' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {s.logoUrl ? (
                    <img src={s.logoUrl} alt={s.name} className="w-4 h-4 rounded object-cover bg-white shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded bg-white/15 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {s.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-4">
        {/* প্রধান */}
        <div className="space-y-1">
          <NavLink to="/dashboard" end className={navLinkClass} onClick={() => setMobileDrawer(false)}>
            <span className="inline-flex items-center gap-2.5">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {!collapsed && <span>ড্যাশবোর্ড</span>}
            </span>
          </NavLink>
        </div>

        {/* অর্ডার ও ডেলিভারি */}
        {(canManageOrders || canManageCourier) && (
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">অর্ডার ও ডেলিভারি</span>
                <span className="flex-1 h-px bg-white/10" />
              </div>
            )}

            {/* অর্ডার */}
            {canManageOrders && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/orders') : toggleGroup('orders'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>অর্ডার</span>}
                  </span>
                  {!collapsed && (
                    <span className="inline-flex items-center gap-1.5">
                      {pendingOrdersCount > 0 && (
                        <span className="text-[11px] font-mono-num text-amber-400">{pendingOrdersCount}</span>
                      )}
                      {expandedGroups.orders ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </span>
                  )}
                </button>

                {!collapsed && expandedGroups.orders && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['সব অর্ডার', '/dashboard/orders', null],
                      ['পেন্ডিং', '/dashboard/orders?status=Pending', pendingOrdersCount],
                      ['কনফার্ম', '/dashboard/orders?status=Confirmed', confirmedCount],
                      ['বুক হয়েছে', '/dashboard/orders?status=Booked', null],
                      ['ডেলিভারি', '/dashboard/orders?status=Delivered', null],
                      ['ফেরত', '/dashboard/orders?status=Returned', null],
                    ].map(([label, to, count]) => (
                      <Link
                        key={String(label)}
                        to={String(to)}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                        {count !== null && Number(count) > 0 && (
                          <span className="font-mono-num text-[11px] text-amber-400">{count}</span>
                        )}
                      </Link>
                    ))}

                    <button
                      type="button"
                      onClick={() => toggleGroup('ordersMore')}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-slate-400 hover:text-white hover:bg-white/5"
                    >
                      <span>আরও ১২টি</span>
                      {expandedGroups.ordersMore ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>

                    {expandedGroups.ordersMore && (
                      <div className="space-y-0.5 pt-0.5">
                        {[
                          ['হোল্ডে আছে', '/dashboard/orders?status=On%20Hold'],
                          ['প্যাক হয়েছে', '/dashboard/orders?status=Packed'],
                          ['পথে আছে', '/dashboard/orders?status=In%20Transit'],
                          ['আংশিক ডেলিভারি', '/dashboard/orders?status=Partial%20Delivery'],
                          ['ক্যানসেল', '/dashboard/orders?status=Cancelled'],
                          ['হারিয়ে গেছে', '/dashboard/orders?status=Lost'],
                          ['টিমের কাজ', '/dashboard/orders/team-work'],
                          ['অটো কল', '/dashboard/orders/auto-call'],
                          ['কল লগ', '/dashboard/orders/call-log'],
                          ['কলের রিপোর্ট', '/dashboard/orders/call-report'],
                          ['অর্ডার সুরক্ষা', '/dashboard/orders/protection'],
                          ['আমার ফ্রড রিপোর্ট', '/dashboard/orders/fraud-report'],
                        ].map(([label, to]) => (
                          <Link
                            key={label}
                            to={to}
                            onClick={() => setMobileDrawer(false)}
                            className={subLinkClass(currentFullUrl === to)}
                          >
                            <span>{label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ইনবক্স */}
                <NavLink to="/dashboard/inbox" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                  <span className="inline-flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>ইনবক্স</span>}
                  </span>
                </NavLink>
              </>
            )}

            {/* ডেলিভারি ও ফেরত */}
            {canManageCourier && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/delivery') : toggleGroup('delivery'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Truck className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>ডেলিভারি</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.delivery ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.delivery && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['পার্সেল', '/dashboard/delivery?tab=parcels'],
                      ['বুকিং বাকি', '/dashboard/delivery?tab=pending_booking'],
                      ['বুকিং হয়নি', '/dashboard/delivery?tab=unbooked'],
                      ['পিকআপ বাকি', '/dashboard/delivery?tab=pickup_pending'],
                      ['পথে আছে', '/dashboard/delivery?tab=in_transit'],
                      ['ডেলিভারি হয়েছে', '/dashboard/delivery?tab=delivered'],
                      ['ডেলিভারি সমস্যা', '/dashboard/delivery?tab=issues'],
                      ['প্যাকিং ডেস্ক', '/dashboard/delivery?tab=packing_desk'],
                      ['পিকআপ চেক', '/dashboard/delivery?tab=pickup_check'],
                      ['রাইডার ডেলিভারি', '/dashboard/delivery?tab=rider_delivery'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/returns') : toggleGroup('returns'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>ফেরত</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.returns ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.returns && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['ফেরত আসছে', '/dashboard/returns?tab=coming'],
                      ['হারিয়ে যেতে পারে', '/dashboard/returns?tab=at_risk'],
                      ['বুঝে নেওয়া হয়েছে', '/dashboard/returns?tab=received'],
                      ['হারিয়ে গেছে', '/dashboard/returns?tab=lost'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}

                {canViewFinancials && (
                  <>
                    <button
                      type="button"
                      onClick={() => (collapsed ? navigate('/dashboard/courier-accounts') : toggleGroup('courierAcc'))}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Wallet className="w-4 h-4 shrink-0" />
                        {!collapsed && <span>কুরিয়ার হিসাব</span>}
                      </span>
                      {!collapsed &&
                        (expandedGroups.courierAcc ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                    </button>
                    {!collapsed && expandedGroups.courierAcc && (
                      <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                        {[
                          ['টাকা মেলানো', '/dashboard/courier-accounts?tab=reconcile'],
                          ['দাবি', '/dashboard/courier-accounts?tab=claims'],
                        ].map(([label, to]) => (
                          <Link
                            key={label}
                            to={to}
                            onClick={() => setMobileDrawer(false)}
                            className={subLinkClass(currentFullUrl === to)}
                          >
                            <span>{label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* ব্যবসা */}
        {(canManageInventory || canManageOrders || canViewFinancials) && (
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">ব্যবসা</span>
                <span className="flex-1 h-px bg-white/10" />
              </div>
            )}

            {/* প্রোডাক্ট ম্যানেজমেন্ট */}
            {canManageInventory && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/products') : toggleGroup('products'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Package className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>প্রোডাক্ট ম্যানেজমেন্ট</span>}
                  </span>
                  {!collapsed && (
                    <span className="inline-flex items-center gap-1.5">
                      {lowStockCount > 0 && (
                        <span className="text-[11px] font-mono-num text-amber-400">{lowStockCount}</span>
                      )}
                      {expandedGroups.products ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </span>
                  )}
                </button>
                {!collapsed && expandedGroups.products && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['সব প্রোডাক্ট', '/dashboard/products?tab=all'],
                      ['স্টকে আছে', '/dashboard/products?tab=in_stock'],
                      ['কিনতে হবে', '/dashboard/products?tab=low_stock'],
                      ['স্টক শেষ', '/dashboard/products?tab=out_of_stock'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={() => toggleGroup('productsMore')}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-slate-400 hover:text-white hover:bg-white/5"
                    >
                      <span>আরও ৩টি</span>
                      {expandedGroups.productsMore ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                    {expandedGroups.productsMore && (
                      <div className="space-y-0.5">
                        {[
                          ['ক্যাটাগরি', '/dashboard/products?tab=categories'],
                          ['ব্র্যান্ড', '/dashboard/products?tab=brands'],
                          ['ইউনিট', '/dashboard/products?tab=units'],
                        ].map(([label, to]) => (
                          <Link
                            key={label}
                            to={to}
                            onClick={() => setMobileDrawer(false)}
                            className={subLinkClass(currentFullUrl === to)}
                          >
                            <span>{label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* কাস্টমার */}
            {canManageOrders && (
              <NavLink to="/dashboard/customers" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <Users className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>কাস্টমার</span>}
                </span>
              </NavLink>
            )}

            {/* টাকার হিসাব */}
            {canViewFinancials && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/accounting') : toggleGroup('accounting'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Calculator className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>টাকার হিসাব</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.accounting ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.accounting && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['লাভ-ক্ষতি', '/dashboard/accounting?tab=pnl'],
                      ['খরচ', '/dashboard/accounting?tab=expense'],
                      ['টাকার খাতা', '/dashboard/accounting?tab=accounts'],
                      ['টাকা আসা-যাওয়া', '/dashboard/accounting?tab=overview'],
                      ['অর্ডারের পেমেন্ট', '/dashboard/accounting?tab=order_payments'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* বিক্রির জায়গা */}
        {(canAccessPos || canAccessOnlineShop || canManageOrders || canAccessMarketing) && (
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">বিক্রির জায়গা</span>
                <span className="flex-1 h-px bg-white/10" />
              </div>
            )}

            {/* POS */}
            {canAccessPos && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/pos') : toggleGroup('pos'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Store className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>দোকানে বিক্রি (POS)</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.pos ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.pos && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['বিক্রির স্ক্রিন', '/dashboard/pos?tab=terminal'],
                      ['ক্যাশ শিফট', '/dashboard/pos?tab=shifts'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* অনলাইন দোকান */}
            {canAccessOnlineShop && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/online-shop') : toggleGroup('onlineShop'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Globe className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>অনলাইন দোকান</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.onlineShop ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.onlineShop && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['দোকানের সেটিংস', '/dashboard/online-shop?tab=settings'],
                      ['পেজসমূহ', '/dashboard/online-shop?tab=pages'],
                      ['ল্যান্ডিং পেজ', '/dashboard/online-shop?tab=landing'],
                      ['চেকআউট সেটিংস', '/dashboard/online-shop?tab=checkout'],
                      ['পেমেন্টের মাধ্যম', '/dashboard/online-shop?tab=payments'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}

            {canManageOrders && (
              <NavLink to="/dashboard/daraz" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>দারাজ</span>}
                </span>
              </NavLink>
            )}

            {canAccessMarketing && (
              <NavLink to="/dashboard/marketing" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>মার্কেটিং ও কুপন</span>}
                </span>
              </NavLink>
            )}
          </div>
        )}

        {/* হিসাব ও টিম */}
        {(canAccessBilling || canAccessReports || canManageTeam || isOwner) && (
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">হিসাব ও টিম</span>
                <span className="flex-1 h-px bg-white/10" />
              </div>
            )}

            {/* ক্রেডিট ও ব্যালেন্স */}
            {canAccessBilling && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/credits') : toggleGroup('credits'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Coins className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>ক্রেডিট ও ব্যালেন্স</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.credits ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.credits && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['এসএমএস ক্রেডিট', '/dashboard/credits?tab=sms'],
                      ['কল ক্রেডিট', '/dashboard/credits?tab=call'],
                      ['AI ক্রেডিট', '/dashboard/credits?tab=ai'],
                    ].map(([label, to]) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setMobileDrawer(false)}
                        className={subLinkClass(currentFullUrl === to)}
                      >
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* রিপোর্ট */}
            {canAccessReports && (
              <>
                <button
                  type="button"
                  onClick={() => (collapsed ? navigate('/dashboard/reports') : toggleGroup('reports'))}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>রিপোর্ট</span>}
                  </span>
                  {!collapsed &&
                    (expandedGroups.reports ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && expandedGroups.reports && (
                  <div className="ml-4 pl-3 border-l border-white/15 space-y-0.5">
                    {[
                      ['অর্ডার রিপোর্ট', '/dashboard/reports?tab=sales', canManageOrders || canViewFinancials],
                      ['ডেলিভারি রিপোর্ট', '/dashboard/reports?tab=delivery', canManageCourier || canManageOrders],
                      ['প্রোডাক্ট রিপোর্ট', '/dashboard/reports?tab=inventory', canManageInventory],
                      ['কুরিয়ারের টাকার রিপোর্ট', '/dashboard/reports?tab=courier', canManageCourier && canViewFinancials],
                      ['কুরিয়ার স্টেটমেন্ট', '/dashboard/reports?tab=statement', canManageCourier && canViewFinancials],
                      ['ফেরতের রিপোর্ট', '/dashboard/reports?tab=returns', canManageCourier || canManageOrders],
                      ['স্টক রিপোর্ট', '/dashboard/reports?tab=stock', canManageInventory],
                    ]
                      .filter(([, , allowed]) => Boolean(allowed))
                      .map(([label, to]) => (
                        <Link
                          key={String(label)}
                          to={String(to)}
                          onClick={() => setMobileDrawer(false)}
                          className={subLinkClass(currentFullUrl === to)}
                        >
                          <span>{label}</span>
                        </Link>
                      ))}
                  </div>
                )}
              </>
            )}

            {canManageTeam && (
              <NavLink to="/dashboard/team" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>টিম ও হাজিরা</span>}
                </span>
              </NavLink>
            )}

            {(isOwner || canManageTeam) && (
              <NavLink to="/dashboard/activity-log" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <History className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>অ্যাক্টিভিটি লগ</span>}
                </span>
              </NavLink>
            )}

            {canAccessBilling && (
              <NavLink to="/dashboard/invoices" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <FileText className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>ইনভয়েস</span>}
                </span>
              </NavLink>
            )}

            {isOwner && (
              <NavLink to="/dashboard/deposit" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <Wallet className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>ডিপোজিট</span>}
                </span>
              </NavLink>
            )}

            {canAccessBilling && (
              <NavLink to="/dashboard/wallet-transactions" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
                <span className="inline-flex items-center gap-2.5">
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>লেনদেন</span>}
                </span>
              </NavLink>
            )}
          </div>
        )}

        {/* সিস্টেম */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-3 flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">সিস্টেম</span>
              <span className="flex-1 h-px bg-white/10" />
            </div>
          )}
          {isOwner && (
            <NavLink to="/dashboard/developer" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
              <span className="inline-flex items-center gap-2.5">
                <Code2 className="w-4 h-4 shrink-0" />
                {!collapsed && <span>API ও Webhook</span>}
              </span>
            </NavLink>
          )}

          {canAccessCourierSettings && (
            <NavLink to="/dashboard/courier-settings" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
              <span className="inline-flex items-center gap-2.5">
                <Truck className="w-4 h-4 shrink-0" />
                {!collapsed && <span>কুরিয়ার সেটিংস</span>}
              </span>
            </NavLink>
          )}

          {canAccessStoreSettings && (
            <NavLink to="/dashboard/settings" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
              <span className="inline-flex items-center gap-2.5">
                <Settings className="w-4 h-4 shrink-0" />
                {!collapsed && <span>সেটিংস</span>}
              </span>
            </NavLink>
          )}

          {isOwner && (
            <NavLink to="/dashboard/subscription" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
              <span className="inline-flex items-center gap-2.5">
                <CreditCard className="w-4 h-4 shrink-0" />
                {!collapsed && <span>সাবস্ক্রিপশন</span>}
              </span>
            </NavLink>
          )}

          <NavLink to="/dashboard/support" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
            <span className="inline-flex items-center gap-2.5">
              <Headphones className="w-4 h-4 shrink-0" />
              {!collapsed && <span>সাপোর্ট ও গাইড</span>}
            </span>
          </NavLink>

          {isSuperAdmin && (
            <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileDrawer(false)}>
              <span className="inline-flex items-center gap-2.5 text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Super Admin</span>}
              </span>
            </NavLink>
          )}
        </div>
      </nav>

      {/* Bottom User Strip */}
      <div className="p-3 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#07865F] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {(currentMember?.name || user?.displayName || 'M').charAt(0).toUpperCase()}
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {currentMember?.name || 'মালিক'}{' '}
                <span className="px-1.5 py-0.5 bg-[#07865F]/30 text-[#13B981] rounded text-[10px] font-medium">
                  {roleLabel}
                </span>
              </p>
              <p className="text-[11px] text-slate-400 truncate font-mono-num">
                {currentMember?.phone || currentMember?.email || activeStore?.phone}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={logout}
          title="লগআউট"
          className="p-1.5 text-slate-400 hover:text-white rounded-lg"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-[#172033]">
      {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:block shrink-0 transition-all duration-200 ${
            collapsed ? 'w-[70px]' : 'w-[252px]'
          } sticky top-0 h-screen`}
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileDrawer && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-[260px] h-full shadow-2xl">
              {renderSidebarContent()}
            </div>
            <div className="flex-1 bg-slate-900/50" onClick={() => setMobileDrawer(false)} />
          </div>
        )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawer(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="মেনু"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:inline-flex p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              title={collapsed ? 'সাইডবার বড় করুন' : 'সাইডবার ছোট করুন'}
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <h1 className="text-base font-bold text-[#172033] truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Confirmation Desk Button */}
            {canManageOrders && (
              <Link
                to="/dashboard/confirmation-desk"
                className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold text-[#172033] whitespace-nowrap"
              >
                <PhoneCall className="w-3.5 h-3.5 text-[#07865F]" />
                <span>কনফার্মেশন ডেস্ক</span>
                {pendingOrdersCount > 0 && (
                  <span className="px-1.5 py-0.5 bg-emerald-50 text-[#07865F] rounded font-mono-num">
                    {pendingOrdersCount}
                  </span>
                )}
              </Link>
            )}

            {/* Wallet Pill (shown on billing views) or + নতুন অর্ডার */}
            {isBillingView && canViewFinancials ? (
              <div className="hidden sm:flex items-center border border-[#07865F]/40 rounded-lg overflow-hidden bg-white">
                <Link
                  to="/dashboard/wallet-transactions"
                  className="px-2.5 py-1 flex items-center gap-1.5 text-xs"
                >
                  <Wallet className="w-3.5 h-3.5 text-[#07865F]" />
                  <div>
                    <span className="block text-[10px] leading-none text-slate-400">টাকা ব্যালেন্স</span>
                    <span className="font-mono-num font-bold text-[#172033]">
                      {formatBDT(activeStore?.walletBalance ?? 0)}
                    </span>
                  </div>
                </Link>
                {isOwner && (
                  <Link
                    to="/dashboard/deposit"
                    className="px-3 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> ডিপোজিট
                  </Link>
                )}
              </div>
            ) : canManageOrders ? (
              <div className="relative flex items-center">
                <Link
                  to="/dashboard/orders/new"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-l-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> নতুন অর্ডার
                </Link>
                <button
                  type="button"
                  onClick={() => setQuickMenu(!quickMenu)}
                  className="px-2 py-1.5 bg-[#066d4d] hover:bg-[#05573e] text-white rounded-r-lg border-l border-white/20"
                  aria-label="দ্রুত অ্যাকশন"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {quickMenu && (
                  <div className="absolute right-0 top-10 w-60 bg-white border border-[#E5E7EB] rounded-xl shadow-xl p-2 z-40">
                    <p className="px-3 py-1.5 text-xs font-bold text-slate-400">কী করতে চান?</p>
                    {canManageInventory && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickMenu(false);
                          navigate('/dashboard/products?action=add');
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-[#172033]"
                      >
                        নতুন প্রোডাক্ট যোগ করুন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenu(false);
                        navigate('/dashboard/customers?action=add');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-[#172033]"
                    >
                      নতুন কাস্টমার যোগ করুন
                    </button>
                    {canViewFinancials && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickMenu(false);
                          navigate('/dashboard/accounting?action=expense');
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-[#172033]"
                      >
                        আজকের খরচ যোগ করুন
                      </button>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickMenu(false);
                          navigate('/dashboard/deposit');
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-[#07865F]"
                      >
                        + ব্যালেন্স ডিপোজিট করুন
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : null}

            {/* Utility Icon Strip */}
            <div className="hidden md:flex items-center gap-1 border border-[#E5E7EB] rounded-lg px-1.5 py-1 bg-white">
              {(canManageOrders || canManageCourier) && (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="p-1.5 text-slate-500 hover:text-[#172033] rounded"
                  title="অর্ডার খুঁজুন"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/dashboard/support')}
                className="p-1.5 text-slate-500 hover:text-[#172033] rounded"
                title="ভিডিও গাইড"
              >
                <PlaySquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="p-1.5 text-[#07865F] hover:bg-emerald-50 rounded"
                title="আলো AI সহকারী"
              >
                <Sparkles className="w-4 h-4" />
              </button>

              {/* Credits Popover */}
              {canViewFinancials && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setCreditsMenu(!creditsMenu);
                      setNotifMenu(false);
                    }}
                    className="p-1.5 text-slate-500 hover:text-[#172033] rounded"
                    title="ক্রেডিট ও ব্যালেন্স"
                  >
                    <Wallet className="w-4 h-4" />
                  </button>
                  {creditsMenu && (
                    <div className="absolute right-0 top-9 w-64 bg-white border border-[#E5E7EB] rounded-xl shadow-xl p-3 z-40">
                      <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                        <span className="text-xs font-bold">ক্রেডিট ও ব্যালেন্স</span>
                        <Link
                          to="/dashboard/credits"
                          onClick={() => setCreditsMenu(false)}
                          className="text-[11px] text-[#07865F] font-semibold"
                        >
                          বিস্তারিত
                        </Link>
                      </div>
                      <div className="mt-2 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span>এসএমএস ক্রেডিট</span>
                          <span className="font-mono-num font-semibold">{activeStore?.smsCredits ?? 50}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>কল ক্রেডিট</span>
                          <span className="font-mono-num font-semibold">{activeStore?.callCredits ?? 25}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>AI ক্রেডিট</span>
                          <span className="font-mono-num font-semibold">{(activeStore?.aiCredits ?? 20000).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[#E5E7EB] font-bold">
                          <span>টাকা ব্যালেন্স</span>
                          <span className="font-mono-num text-[#07865F]">{formatBDT(activeStore?.walletBalance ?? 0)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifMenu(!notifMenu);
                    setCreditsMenu(false);
                  }}
                  className="relative p-1.5 text-slate-500 hover:text-[#172033] rounded"
                  title="নোটিফিকেশন"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifs > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                      {unreadNotifs}
                    </span>
                  )}
                </button>
                {notifMenu && (
                  <div className="absolute right-0 top-9 w-72 bg-white border border-[#E5E7EB] rounded-xl shadow-xl p-3 z-40">
                    <p className="text-xs font-bold pb-2 border-b border-[#E5E7EB]">নোটিফিকেশন</p>
                    {unreadNotifs === 0 ? (
                      <p className="text-xs text-slate-500 py-5 text-center">নতুন কোনো নোটিফিকেশন নেই</p>
                    ) : (
                      <div className="mt-2 space-y-2 text-xs">
                        {pendingOrdersCount > 0 && (
                          <Link
                            to="/dashboard/confirmation-desk"
                            onClick={() => setNotifMenu(false)}
                            className="block p-2 rounded-lg bg-amber-50 text-amber-900"
                          >
                            {pendingOrdersCount}টি পেন্ডিং অর্ডার কনফার্মেশনের অপেক্ষায় আছে।
                          </Link>
                        )}
                        {lowStockCount > 0 && (
                          <Link
                            to="/dashboard/products?tab=low_stock"
                            onClick={() => setNotifMenu(false)}
                            className="block p-2 rounded-lg bg-red-50 text-red-900"
                          >
                            {lowStockCount}টি প্রোডাক্টের স্টক কমে গেছে।
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Alo AI Quick Trigger */}
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="md:hidden p-2 text-[#07865F] border border-[#E5E7EB] rounded-lg"
              aria-label="আলো AI"
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {/* Top-Right Profile Avatar & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenu(!profileMenu);
                  setNotifMenu(false);
                  setCreditsMenu(false);
                  setQuickMenu(false);
                }}
                className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 text-[#07865F] font-bold text-xs flex items-center justify-center uppercase hover:bg-emerald-100 transition-colors"
                aria-label="প্রোফাইল মেনু"
              >
                {(currentMember?.name || activeStore?.name || 'S').charAt(0)}
              </button>

              {profileMenu && (
                <div className="absolute right-0 top-11 w-64 bg-white border border-[#E5E7EB] rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="p-3.5 flex items-center gap-3 border-b border-[#E5E7EB]">
                    <span className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-[#07865F] font-bold text-sm flex items-center justify-center uppercase shrink-0">
                      {(currentMember?.name || activeStore?.name || 'S').charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] truncate">
                        {currentMember?.name || activeStore?.name || 'দোকান'}
                      </p>
                      <p className="text-[11px] font-bold text-[#07865F]">
                        {roleLabel} · {activeStore?.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num truncate">
                        {currentMember?.phone || currentMember?.email || activeStore?.phone || ''}
                      </p>
                    </div>
                  </div>
                  <div className="py-1 text-xs">
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenu(false);
                          navigate('/dashboard/settings?section=stores');
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2.5 text-[#172033] font-medium border-b border-[#E5E7EB]/60"
                      >
                        <User className="w-4 h-4 text-slate-400" /> আমার প্রোফাইল
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleInstallApp}
                      className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2.5 text-[#172033] font-medium border-b border-[#E5E7EB]/60"
                    >
                      <Smartphone className="w-4 h-4 text-slate-400" /> মোবাইল অ্যাপ ইনস্টল করুন
                    </button>
                    <button
                      type="button"
                      onClick={handleInstallApp}
                      className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2.5 text-[#172033] font-medium border-b border-[#E5E7EB]/60"
                    >
                      <Download className="w-4 h-4 text-slate-400" /> অ্যাপ হিসেবে ইনস্টল করুন
                    </button>
                    {canAccessStoreSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenu(false);
                          navigate('/dashboard/settings');
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2.5 text-[#172033] font-medium border-b border-[#E5E7EB]/60"
                      >
                        <Settings className="w-4 h-4 text-slate-400" /> সেটিংস
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenu(false);
                        logout();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-red-50 flex items-center gap-2.5 text-[#172033] hover:text-red-600 font-medium"
                    >
                      <LogOut className="w-4 h-4 text-slate-400" /> লগআউট
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5E7EB] h-14 px-2 flex items-center justify-around no-print">
        <Link to="/dashboard" className="flex flex-col items-center text-[11px] font-medium text-slate-600">
          <LayoutDashboard className="w-4 h-4" />
          <span>হোম</span>
        </Link>
        {canManageOrders && (
          <Link to="/dashboard/orders" className="flex flex-col items-center text-[11px] font-medium text-slate-600">
            <ShoppingCart className="w-4 h-4" />
            <span>অর্ডার</span>
          </Link>
        )}
        {canManageOrders && (
          <Link
            to="/dashboard/orders/new"
            className="w-10 h-10 rounded-full bg-[#07865F] text-white flex items-center justify-center shadow"
            aria-label="নতুন অর্ডার"
          >
            <Plus className="w-5 h-5" />
          </Link>
        )}
        {canManageOrders && (
          <Link to="/dashboard/confirmation-desk" className="flex flex-col items-center text-[11px] font-medium text-slate-600">
            <PhoneCall className="w-4 h-4" />
            <span>কনফার্ম</span>
          </Link>
        )}
        {canManageCourier && (
          <Link to="/dashboard/delivery" className="flex flex-col items-center text-[11px] font-medium text-slate-600">
            <Truck className="w-4 h-4" />
            <span>ডেলিভারি</span>
          </Link>
        )}
        {canManageInventory && (
          <Link to="/dashboard/products" className="flex flex-col items-center text-[11px] font-medium text-slate-600">
            <Package className="w-4 h-4" />
            <span>স্টক</span>
          </Link>
        )}
      </nav>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-start justify-center pt-20 p-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-lg w-full p-4 shadow-2xl">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E5E7EB]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="অর্ডার নম্বর, কাস্টমারের নাম বা মোবাইল নম্বর লিখুন..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-[#E5E7EB]">
              {!globalQuery.trim() ? (
                <p className="text-xs text-slate-400 py-6 text-center">অর্ডার বা কাস্টমার খুঁজতে টাইপ করুন...</p>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">কোনো অর্ডার পাওয়া যায়নি</p>
              ) : (
                searchResults.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setGlobalQuery('');
                      navigate(`/dashboard/orders?search=${encodeURIComponent(o.orderNumber)}`);
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between hover:bg-slate-50 text-left text-xs"
                  >
                    <div>
                      <span className="font-mono-num font-bold text-[#07865F]">{o.orderNumber}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="font-medium">{o.customerName}</span>
                    </div>
                    <span className="font-mono-num font-semibold">{formatBDT(o.totalAmount)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Alo AI Drawer */}
      <AloAiDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
};
