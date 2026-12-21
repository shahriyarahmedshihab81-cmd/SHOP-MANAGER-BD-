import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  Banknote,
  Truck,
  CheckCircle2,
  RotateCcw,
  TrendingUp,
  Database,
  Trash2,
  AlertTriangle,
  ArrowRight,
  Users,
  BarChart3,
  History,
  Wallet,
  Star,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatBDT, formatDateBD } from '../../lib/formatters';
import { getMemberCapabilities } from '../../lib/permissions';

type DateRangeKey = 'today' | 'yesterday' | '7d' | '15d' | '30d' | 'this_month' | 'last_month';

interface CashAccountItem {
  id: string;
  name: string;
  accountType: string;
  balance: number;
}

export const OverviewPage: React.FC = () => {
  const { activeStore, userProfile, currentMember, user } = useAuth();
  const { orders, products, parcels, transactions, loadDemoData, clearDemoData } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const [dateRange, setDateRange] = useState<DateRangeKey>('15d');
  const [hideSetup, setHideSetup] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [recentTab, setRecentTab] = useState<'all' | 'new' | 'updated'>('all');
  const [cashAccounts, setCashAccounts] = useState<CashAccountItem[]>([]);

  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const canViewFinancials = caps.canViewFinancials;

  useEffect(() => {
    if (!activeStore?.id || !canViewFinancials) {
      setCashAccounts([]);
      return;
    }
    const u = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'cash_accounts'), orderBy('createdAt', 'desc'), limit(10)),
      (snap) => setCashAccounts(snap.docs.map((d) => d.data() as CashAccountItem)),
      () => {}
    );
    return u;
  }, [activeStore?.id, canViewFinancials]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const start = new Date();
    if (dateRange === 'today') {
      start.setHours(0, 0, 0, 0);
    } else if (dateRange === 'yesterday') {
      start.setDate(now.getDate() - 1);
      start.setHours(0, 0, 0, 0);
    } else if (dateRange === '7d') {
      start.setDate(now.getDate() - 7);
    } else if (dateRange === '15d') {
      start.setDate(now.getDate() - 15);
    } else if (dateRange === '30d') {
      start.setDate(now.getDate() - 30);
    } else if (dateRange === 'this_month') {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
    } else if (dateRange === 'last_month') {
      start.setMonth(now.getMonth() - 1, 1);
      start.setHours(0, 0, 0, 0);
    }

    return orders.filter((o) => {
      if (!o.createdAt) return true;
      const d = o.createdAt.toDate();
      return d >= start;
    });
  }, [orders, dateRange]);

  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todaysOrders = orders.filter((o) => {
      const d = o.createdAt ? o.createdAt.toDate().toISOString().slice(0, 10) : todayStr;
      return d === todayStr;
    }).length;

    const validSales = filteredOrders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');
    const totalSales = validSales.reduce((s, o) => s + o.totalAmount, 0);
    const delivered = filteredOrders.filter((o) => o.status === 'Delivered');
    const returned = filteredOrders.filter((o) => o.status === 'Returned');
    const completedTotal = delivered.length + returned.length;
    const successRate = completedTotal > 0 ? Math.round((delivered.length / completedTotal) * 100) : 0;

    const cogs = delivered.reduce((sum, ord) => {
      const itemCost = (ord.items || []).reduce((c, it) => c + (it.purchasePrice || 0) * it.quantity, 0);
      return sum + itemCost;
    }, 0);
    const expenses = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const deliveredRevenue = delivered.reduce((s, o) => s + o.totalAmount, 0);
    const netProfit = deliveredRevenue - cogs - expenses;

    const confirmPending = orders.filter((o) => o.status === 'Pending');
    const bookingPending = orders.filter((o) => ['Confirmed', 'Processing', 'Ready to Ship', 'Packed'].includes(o.status));
    const packedBookingPending = orders.filter((o) => o.status === 'Packed');
    const pickupPending = orders.filter((o) => o.status === 'Booked');
    const inTransit = orders.filter((o) => ['Picked Up', 'In Transit'].includes(o.status));
    const delayedParcels = parcels.filter((p) => p.status === 'Issue');
    const returnInProgress = orders.filter((o) => o.status === 'Returned');

    const courierReceivable = parcels
      .filter((p) => p.reconciliationStatus === 'pending' || p.reconciliationStatus === 'short')
      .reduce((s, p) => s + Math.max(0, p.expectedCod - p.receivedCod), 0);

    return {
      todaysOrders,
      totalCount: filteredOrders.length,
      totalSales,
      deliveredCount: delivered.length,
      returnedCount: returned.length,
      successRate,
      netProfit,
      expenses,
      courierReceivable,
      confirmPending,
      bookingPending,
      packedBookingPending,
      pickupPending,
      inTransit,
      delayedParcels,
      returnInProgress,
    };
  }, [orders, filteredOrders, parcels, transactions]);

  const hourlyTeamActivity = useMemo(() => {
    const slots = [
      { label: 'সকাল ৮', hour: 8, কাজ: 0 },
      { label: 'সকাল ১০', hour: 10, কাজ: 0 },
      { label: 'দুপুর ১২', hour: 12, কাজ: 0 },
      { label: 'দুপুর ২', hour: 14, কাজ: 0 },
      { label: 'বিকেল ৪', hour: 16, কাজ: 0 },
      { label: 'সন্ধ্যা ৬', hour: 18, কাজ: 0 },
      { label: 'রাত ৮', hour: 20, কাজ: 0 },
      { label: 'রাত ১০', hour: 22, কাজ: 0 },
    ];
    const todayStr = new Date().toISOString().slice(0, 10);
    let totalTodayWork = 0;
    orders.forEach((o) => {
      if (!o.updatedAt) return;
      const d = o.updatedAt.toDate();
      if (d.toISOString().slice(0, 10) !== todayStr) return;
      totalTodayWork++;
      const hr = d.getHours();
      const idx = Math.min(slots.length - 1, Math.max(0, Math.floor((hr - 8) / 2)));
      slots[idx].কাজ += 1;
    });
    return { slots, totalTodayWork };
  }, [orders]);

  const courierBreakdown = useMemo(() => {
    const map: Record<string, { name: string; total: number; delivered: number }> = {};
    parcels.forEach((p) => {
      if (!map[p.courier]) map[p.courier] = { name: p.courier, total: 0, delivered: 0 };
      map[p.courier].total += 1;
      if (p.status === 'Delivered') map[p.courier].delivered += 1;
    });
    return Object.values(map);
  }, [parcels]);

  const sourceBreakdown = useMemo(() => {
    const labels: Record<string, string> = {
      facebook: 'Facebook',
      website: 'Website',
      messenger: 'Messenger',
      whatsapp: 'WhatsApp',
      phone: 'Phone',
      pos: 'POS',
      daraz: 'Daraz',
    };
    const counts: Record<string, number> = {};
    filteredOrders.forEach((o) => {
      const src = o.source || 'facebook';
      counts[src] = (counts[src] || 0) + 1;
    });
    return Object.entries(counts).map(([k, v]) => ({ name: labels[k] || k, অর্ডার: v }));
  }, [filteredOrders]);

  const topSellingProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; revenue: number }> = {};
    filteredOrders
      .filter((o) => o.status === 'Delivered')
      .forEach((o) => {
        (o.items || []).forEach((it) => {
          if (!map[it.productId]) map[it.productId] = { name: it.name, qty: 0, revenue: 0 };
          map[it.productId].qty += it.quantity;
          map[it.productId].revenue += it.total;
        });
      });
    return Object.values(map)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [filteredOrders]);

  const recentChanges = useMemo(() => {
    const list = orders.slice(0, 8);
    if (recentTab === 'new') return list.filter((o) => o.status === 'Pending');
    if (recentTab === 'updated') return list.filter((o) => o.status !== 'Pending');
    return list;
  }, [orders, recentTab]);

  const chartData = useMemo(() => {
    const map: Record<string, { label: string; বিক্রি: number; অর্ডার: number; লাভ: number }> = {};
    filteredOrders.forEach((o) => {
      const label = o.createdAt ? formatDateBD(o.createdAt).slice(0, 5) : 'আজ';
      if (!map[label]) map[label] = { label, বিক্রি: 0, অর্ডার: 0, লাভ: 0 };
      map[label].অর্ডার += 1;
      if (o.status !== 'Cancelled' && o.status !== 'Returned') {
        map[label].বিক্রি += o.totalAmount;
        const itemCost = (o.items || []).reduce((c, it) => c + (it.purchasePrice || 0) * it.quantity, 0);
        map[label].লাভ += Math.max(0, o.totalAmount - itemCost);
      }
    });
    const list = Object.values(map).slice(-7);
    return list.length > 0 ? list : [{ label: 'আজ', বিক্রি: 0, অর্ডার: 0, লাভ: 0 }];
  }, [filteredOrders]);

  const lowStockProducts = products.filter((p) => p.stockQty <= (p.lowStockAlert || 5));

  const setupSteps = [
    {
      num: 1,
      title: 'প্রোডাক্ট যোগ করুন',
      desc: 'যা বিক্রি করেন তার নাম, দাম আর স্টক দিন',
      done: products.length > 0,
      cta: 'যোগ করুন',
      to: '/dashboard/products',
    },
    {
      num: 2,
      title: 'কুরিয়ার যুক্ত করুন',
      desc: 'এক ক্লিকে পার্সেল বুক করতে কুরিয়ার অ্যাকাউন্ট দেখুন',
      done: parcels.length > 0,
      cta: 'যুক্ত করুন',
      to: '/dashboard/delivery',
    },
    {
      num: 3,
      title: 'দোকানের তথ্য দিন',
      desc: 'দোকানের ফোন নম্বর ও ঠিকানা দিন, চালান আর লেবেলে ছাপা হয়',
      done: Boolean(activeStore?.address && activeStore.address !== 'ঢাকা, বাংলাদেশ'),
      cta: 'তথ্য দিন',
      to: '/dashboard/settings',
    },
    {
      num: 4,
      title: 'স্টাফ যোগ করুন (দরকার হলে)',
      desc: 'কনফার্মেশন বা প্যাকিংয়ে যারা সাহায্য করে তাদের যোগ করুন',
      done: false,
      cta: 'যোগ করুন',
      to: '/dashboard/team',
    },
  ];
  const completedSteps = setupSteps.filter((s) => s.done).length;

  const trackedParcelsCount = parcels.length;
  const parcelUsageCost = trackedParcelsCount * 0.5;
  const estimatedBill = Math.max(100, Math.round(parcelUsageCost));
  const billProgressPct = Math.min(100, Math.round((parcelUsageCost / 100) * 100));

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      await loadDemoData();
      showToast('নমুনা ডাটা লোড হয়েছে!', 'success', 'পাঞ্জাবি, জামদানি শাড়ি ও নমুনা অর্ডার যুক্ত হয়েছে।');
    } catch {
      showToast('নমুনা ডাটা লোড করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleClearDemo = async () => {
    const ok = await confirmAction({
      title: 'ডেমো ডাটা মুছে ফেলবেন?',
      message: 'শুধুমাত্র সিস্টেমের তৈরি করা ডেমো প্রোডাক্ট, অর্ডার ও কাস্টমার মুছে যাবে। আপনার নিজস্ব লাইভ ডাটা অক্ষত থাকবে।',
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
    });
    if (!ok) return;
    await clearDemoData();
    showToast('ডেমো ডাটা পরিষ্কার করা হয়েছে।', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">
            স্বাগতম, {currentMember?.name || userProfile?.name || activeStore?.name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeStore?.name} · {caps.roleLabel} · {activeStore?.demoSeeded ? 'ডেমো + লাইভ ডাটা মোড' : 'লাইভ স্টোর মোড'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {caps.isOwner &&
            (!activeStore?.demoSeeded ? (
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#07865F] text-[#07865F] hover:bg-emerald-50 text-xs font-semibold rounded-lg transition-colors"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding ? 'লোড হচ্ছে...' : 'নমুনা ডাটা লোড করুন'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClearDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> ডেমো ডাটা মুছুন
              </button>
            ))}

          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
            className="px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold text-[#172033] focus:outline-none focus:border-[#07865F]"
          >
            <option value="today">আজ</option>
            <option value="yesterday">গতকাল</option>
            <option value="7d">গত ৭ দিন</option>
            <option value="15d">গত ১৫ দিন</option>
            <option value="30d">গত ৩০ দিন</option>
            <option value="this_month">এই মাস</option>
            <option value="last_month">গত মাস</option>
          </select>
        </div>
      </div>

      {/* Onboarding Setup Checklist (Owner Only) */}
      {caps.isOwner && !hideSetup && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
            <p className="text-sm font-bold text-[#172033]">
              শুরু করার ধাপ{' '}
              <span className="text-xs font-normal text-slate-500 ml-1">
                ৪টির মধ্যে {completedSteps}টি হয়েছে
              </span>
            </p>
            <button
              type="button"
              onClick={() => setHideSetup(true)}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium"
            >
              হাইড করুন
            </button>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {setupSteps.map((st) => (
              <div key={st.num} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span
                    className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
                      st.done ? 'bg-[#07865F] text-white' : 'bg-emerald-50 text-[#07865F]'
                    }`}
                  >
                    {st.num}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">{st.title}</p>
                    <p className="text-xs text-slate-500">{st.desc}</p>
                  </div>
                </div>
                <Link
                  to={st.to}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    st.done
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-[#07865F] text-white hover:bg-[#066d4d]'
                  }`}
                >
                  {st.done ? 'সম্পন্ন' : st.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>মোট অর্ডার</span>
            <ShoppingCart className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num mt-2">{stats.totalCount}</p>
          <p className="text-[11px] text-slate-400 mt-1">আজকের অর্ডার: {stats.todaysOrders}টি</p>
        </div>

        {canViewFinancials && (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>মোট বিক্রি</span>
              <Banknote className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold font-mono-num mt-2">{formatBDT(stats.totalSales)}</p>
            <p className="text-[11px] text-slate-400 mt-1">কুরিয়ার পাওনা: {formatBDT(stats.courierReceivable)}</p>
          </div>
        )}

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ডেলিভারি হয়েছে</span>
            <Truck className="w-4 h-4 text-[#07865F]" />
          </div>
          <p className="text-2xl font-bold font-mono-num mt-2">{stats.deliveredCount}</p>
          <p className="text-[11px] text-slate-400 mt-1">পথে আছে: {stats.inTransit.length}টি</p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>সফল ডেলিভারি</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num mt-2">
            {stats.deliveredCount + stats.returnedCount > 0 ? `${stats.successRate}%` : '-'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.deliveredCount} ডেলিভারি · {stats.returnedCount} ফেরত
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>রিটার্ন</span>
            <RotateCcw className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold font-mono-num mt-2 text-red-600">{stats.returnedCount}</p>
          <p className="text-[11px] text-slate-400 mt-1">ফেরতের পথে ও সম্পন্ন</p>
        </div>

        {canViewFinancials ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>নিট লাভ</span>
              <TrendingUp className="w-4 h-4 text-[#07865F]" />
            </div>
            <p className={`text-2xl font-bold font-mono-num mt-2 ${stats.netProfit >= 0 ? 'text-[#07865F]' : 'text-red-600'}`}>
              {formatBDT(stats.netProfit)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">মোট খরচ: {formatBDT(stats.expenses)}</p>
          </div>
        ) : caps.canManageInventory ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>স্টক সতর্কতা</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold font-mono-num mt-2">{lowStockProducts.length}</p>
            <p className="text-[11px] text-slate-400 mt-1">কম স্টক প্রোডাক্ট</p>
          </div>
        ) : (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>কনফার্ম বাকি</span>
              <ShoppingCart className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold font-mono-num mt-2">{stats.confirmPending.length}</p>
            <p className="text-[11px] text-slate-400 mt-1">বুকিং বাকি: {stats.bookingPending.length}টি</p>
          </div>
        )}
      </div>

      {/* চলমান অর্ডার এখন কোথায় */}
      {(caps.canManageOrders || caps.canManageCourier) && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#172033]">চলমান অর্ডার এখন কোথায়</h3>
            <span className="text-xs font-semibold text-slate-500">
              {stats.confirmPending.length + stats.bookingPending.length + stats.pickupPending.length + stats.inTransit.length}টি চলমান অর্ডার
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-amber-800 mb-4">
                <span>আমাদের হাতে</span>
                <span className="font-mono-num">{stats.confirmPending.length + stats.bookingPending.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-center">
                <Link
                  to={caps.canManageOrders ? '/dashboard/confirmation-desk' : '/dashboard'}
                  className="bg-white/80 rounded-lg p-3 border border-amber-200/60"
                >
                  <p className="text-xl font-bold font-mono-num text-[#172033]">{stats.confirmPending.length}</p>
                  <p className="text-xs text-slate-600 mt-1">কনফার্ম বাকি</p>
                  {canViewFinancials && (
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {formatBDT(stats.confirmPending.reduce((s, o) => s + o.totalAmount, 0))}
                    </p>
                  )}
                </Link>
                <Link
                  to={caps.canManageCourier ? '/dashboard/delivery?tab=pending_booking' : '/dashboard/orders'}
                  className="bg-white/80 rounded-lg p-3 border border-amber-200/60"
                >
                  <p className="text-xl font-bold font-mono-num text-[#172033]">{stats.bookingPending.length}</p>
                  <p className="text-xs text-slate-600 mt-1">বুকিং বাকি</p>
                  {canViewFinancials && (
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {formatBDT(stats.bookingPending.reduce((s, o) => s + o.totalAmount, 0))}
                    </p>
                  )}
                </Link>
              </div>
            </div>

            <div className="rounded-xl bg-sky-50/70 border border-sky-200/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-sky-800 mb-4">
                <span>কুরিয়ারের হাতে</span>
                <span className="font-mono-num">{stats.pickupPending.length + stats.inTransit.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-center">
                <Link
                  to={caps.canManageCourier ? '/dashboard/delivery?tab=pickup_pending' : '/dashboard/orders'}
                  className="bg-white/80 rounded-lg p-3 border border-sky-200/60"
                >
                  <p className="text-xl font-bold font-mono-num text-[#172033]">{stats.pickupPending.length}</p>
                  <p className="text-xs text-slate-600 mt-1">পিকআপ বাকি</p>
                  {canViewFinancials && (
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {formatBDT(stats.pickupPending.reduce((s, o) => s + o.totalAmount, 0))}
                    </p>
                  )}
                </Link>
                <Link
                  to={caps.canManageCourier ? '/dashboard/delivery?tab=in_transit' : '/dashboard/orders'}
                  className="bg-white/80 rounded-lg p-3 border border-sky-200/60"
                >
                  <p className="text-xl font-bold font-mono-num text-[#172033]">{stats.inTransit.length}</p>
                  <p className="text-xs text-slate-600 mt-1">পথে আছে</p>
                  {canViewFinancials && (
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {formatBDT(stats.inTransit.reduce((s, o) => s + o.totalAmount, 0))}
                    </p>
                  )}
                </Link>
              </div>
            </div>

            <div className="rounded-xl bg-rose-50/70 border border-rose-200/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-rose-800 mb-4">
                <span>ফেরতের পথে / রিটার্ন</span>
                <span className="font-mono-num">{stats.returnInProgress.length}</span>
              </div>
              <Link
                to={caps.canManageCourier ? '/dashboard/returns' : '/dashboard/orders?status=Returned'}
                className="block bg-white/80 rounded-lg p-3 border border-rose-200/60 text-center"
              >
                <p className="text-xl font-bold font-mono-num text-rose-700">{stats.returnInProgress.length}</p>
                <p className="text-xs text-slate-600 mt-1">ফেরত পার্সেল</p>
                {canViewFinancials && (
                  <p className="text-[11px] font-mono-num text-slate-400">
                    {formatBDT(stats.returnInProgress.reduce((s, o) => s + o.totalAmount, 0))}
                  </p>
                )}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Team Hourly Timeline + Action Checklist */}
      {(caps.canManageOrders || caps.canManageTeam || caps.canManageCourier || caps.canManageInventory) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {(caps.canManageOrders || caps.canManageTeam) && (
            <div className={`${caps.canManageCourier || caps.canManageInventory ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-[#172033]">টিম (আজকের কাজের সময়রেখা)</h3>
                <Link to="/dashboard/orders/team-work" className="text-xs font-semibold text-[#07865F]">
                  বিস্তারিত →
                </Link>
              </div>
              {hourlyTeamActivity.totalTodayWork === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <div className="flex justify-between text-[11px] text-slate-400 border-t border-[#E5E7EB] pt-2 mb-6">
                    {hourlyTeamActivity.slots.map((s) => (
                      <span key={s.label}>{s.label}</span>
                    ))}
                  </div>
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] inline-flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </span>
                  <p className="text-xs font-bold text-[#172033]">আজ এখনো কেউ অর্ডারে কাজ করেননি</p>
                  <p className="text-[11px] text-slate-500">
                    কেউ অর্ডার কনফার্ম বা আপডেট করলে এখানে ঘণ্টা ধরে দেখা যাবে
                  </p>
                </div>
              ) : (
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlyTeamActivity.slots}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="কাজ" fill="#07865F" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {(caps.canManageCourier || caps.canManageInventory) && (
            <div className={`${caps.canManageOrders || caps.canManageTeam ? 'lg:col-span-4' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]`}>
              {[
                ...(caps.canManageCourier
                  ? [
                      { label: 'প্যাক হয়েছে, কুরিয়ারে বুকিং বাকি', count: stats.packedBookingPending.length, to: '/dashboard/delivery?tab=pending_booking' },
                      { label: 'পার্সেল দেরি হচ্ছে', count: stats.delayedParcels.length, to: '/dashboard/delivery?tab=issues' },
                      { label: 'ফেরত পার্সেল বুঝে নেওয়া বাকি', count: stats.returnInProgress.length, to: '/dashboard/returns?tab=coming' },
                    ]
                  : []),
                ...(caps.canManageInventory
                  ? [{ label: 'প্রোডাক্টের স্টক কম', count: lowStockProducts.length, to: '/dashboard/products?tab=low_stock' }]
                  : []),
              ].map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  className="px-4 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-bold text-slate-500 w-4">{item.count}</span>
                    <span className="font-medium text-[#172033]">{item.label}</span>
                  </div>
                  {item.count === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-[#13B981] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Courier & Order Sources */}
      {(caps.canManageCourier || caps.canManageOrders || canViewFinancials) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {(caps.canManageCourier || canViewFinancials) && (
            <div className={`${caps.canManageOrders || canViewFinancials ? 'lg:col-span-4' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col`}>
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold text-[#172033]">কুরিয়ার</h3>
                {caps.canAccessReports && (
                  <Link to="/dashboard/reports?tab=courier" className="px-2.5 py-1 border border-[#E5E7EB] rounded-md text-xs font-semibold hover:bg-slate-50">
                    রিপোর্ট
                  </Link>
                )}
              </div>
              {courierBreakdown.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mb-2">
                    <Truck className="w-4 h-4" />
                  </span>
                  <p className="text-xs font-bold text-[#172033]">এখনো কোনো পার্সেল কুরিয়ারে যায়নি</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    কুরিয়ারে পার্সেল বুক করলে কোন কুরিয়ার কেমন ডেলিভারি দিচ্ছে এখানে দেখা যাবে
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5 text-xs">
                  {courierBreakdown.map((c) => {
                    const rate = c.total > 0 ? Math.round((c.delivered / c.total) * 100) : 0;
                    return (
                      <div key={c.name} className="space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span>{c.name}</span>
                          <span className="font-mono-num text-[#07865F]">{c.delivered}/{c.total} ({rate}%)</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#07865F]" style={{ width: `${rate}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {(caps.canManageOrders || canViewFinancials) && (
            <div className={`${caps.canManageCourier || canViewFinancials ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col`}>
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold text-[#172033]">অর্ডার কোথা থেকে আসে</h3>
                {caps.canAccessReports && (
                  <Link to="/dashboard/reports?tab=sales" className="px-2.5 py-1 border border-[#E5E7EB] rounded-md text-xs font-semibold hover:bg-slate-50">
                    রিপোর্ট
                  </Link>
                )}
              </div>
              {sourceBreakdown.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mb-2">
                    <BarChart3 className="w-4 h-4" />
                  </span>
                  <p className="text-xs font-bold text-[#172033]">এই সময়ে কোনো অর্ডার আসেনি</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    অর্ডার এলে এখানে প্রতিদিনের ও সোর্স অনুযায়ী হিসাব দেখা যাবে
                  </p>
                </div>
              ) : (
                <div className="h-44 mt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sourceBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="অর্ডার" fill="#13B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* সাম্প্রতিক পরিবর্তন & টাকা কোথায় আছে */}
      {(caps.canManageOrders || caps.canManageCourier || canViewFinancials) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className={`${canViewFinancials ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold text-[#172033]">সাম্প্রতিক পরিবর্তন</h3>
              <div className="inline-flex border border-[#E5E7EB] rounded-lg p-0.5 text-[11px]">
                {(
                  [
                    ['all', `সব ${orders.slice(0, 8).length}`],
                    ['new', `নতুন ${orders.slice(0, 8).filter((o) => o.status === 'Pending').length}`],
                    ['updated', `বদল ${orders.slice(0, 8).filter((o) => o.status !== 'Pending').length}`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRecentTab(k)}
                    className={`px-2.5 py-1 rounded-md font-semibold ${
                      recentTab === k ? 'bg-[#172033] text-white' : 'text-slate-500'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {recentChanges.length === 0 ? (
              <div className="py-10 text-center">
                <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] inline-flex items-center justify-center mb-2">
                  <History className="w-4 h-4" />
                </span>
                <p className="text-xs font-bold text-[#172033]">এখনো কোনো পরিবর্তন নেই</p>
                <p className="text-[11px] text-slate-500 mt-0.5">অর্ডারে কাজ হলে এখানে দেখা যাবে</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] text-xs mt-1">
                {recentChanges.slice(0, 5).map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num font-bold text-[#07865F]">{o.orderNumber}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-medium">{o.customerName}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-semibold">{o.status}</span>
                      {canViewFinancials && <span className="font-mono-num font-bold">{formatBDT(o.totalAmount)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {canViewFinancials && (
            <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold text-[#172033]">টাকা কোথায় আছে</h3>
                <Link to="/dashboard/accounting?tab=accounts" className="px-2.5 py-1 border border-[#E5E7EB] rounded-md text-xs font-semibold hover:bg-slate-50">
                  সব দেখুন
                </Link>
              </div>
              {cashAccounts.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mb-2">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <p className="text-xs font-bold text-[#172033]">এখনো কোনো টাকার খাতা নেই</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ক্যাশ বাক্স, ব্যাংক বা বিকাশের খাতা যোগ করলে কোথায় কত টাকা আছে এখানে দেখা যাবে
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] text-xs mt-1">
                  {cashAccounts.map((acc) => (
                    <div key={acc.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold">{acc.name}</p>
                        <p className="text-[11px] text-slate-400">{acc.accountType}</p>
                      </div>
                      <span className="font-mono-num font-bold text-[#07865F]">{formatBDT(acc.balance)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* বেশি বিক্রি & আমাদের বিল */}
      {(caps.canManageInventory || caps.canManageOrders || caps.canAccessBilling) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {(caps.canManageInventory || caps.canManageOrders || canViewFinancials) && (
            <div className={`${caps.canAccessBilling ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col`}>
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold text-[#172033]">বেশি বিক্রি</h3>
                {caps.canManageInventory && (
                  <Link to="/dashboard/products" className="px-2.5 py-1 border border-[#E5E7EB] rounded-md text-xs font-semibold hover:bg-slate-50">
                    সব দেখুন
                  </Link>
                )}
              </div>
              {topSellingProducts.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mb-2">
                    <Star className="w-4 h-4" />
                  </span>
                  <p className="text-xs font-bold text-[#172033]">এই সময়ে কোনো প্রোডাক্ট ডেলিভারি হয়নি</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    প্রোডাক্ট ডেলিভারি হলে বেশি বিক্রি হওয়া প্রোডাক্ট এখানে দেখা যাবে
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] text-xs mt-1">
                  {topSellingProducts.map((tp, idx) => (
                    <div key={tp.name} className="py-3 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded bg-emerald-50 text-[#07865F] font-mono-num font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-semibold">{tp.name}</span>
                      </div>
                      <div className="flex items-center gap-4 font-mono-num">
                        <span className="text-slate-500">{tp.qty} পিস</span>
                        {canViewFinancials && <span className="font-bold text-[#07865F]">{formatBDT(tp.revenue)}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* আমাদের বিল Card */}
          {caps.canAccessBilling && (
            <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold text-[#172033]">আমাদের বিল</h3>
                <Link to="/dashboard/invoices" className="px-2.5 py-1 border border-[#E5E7EB] rounded-md text-xs font-semibold hover:bg-slate-50">
                  বিল দেখুন
                </Link>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-[#07865F]">● চলছে</span>
                  <p className="text-2xl font-bold font-mono-num text-[#172033] mt-0.5">{formatBDT(estimatedBill)}</p>
                  <p className="text-[11px] text-slate-400">মাসিক বিলিং সাইকেল</p>
                </div>
                <div className="w-14 h-14 rounded-full border-4 border-[#07865F] flex flex-col items-center justify-center text-center">
                  <span className="text-sm font-bold font-mono-num leading-none">৩০</span>
                  <span className="text-[9px] text-slate-500 mt-0.5">দিন বাকি</span>
                </div>
              </div>

              <div className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span>পার্সেলের হিসাবে {formatBDT(parcelUsageCost)}</span>
                  <span className="font-semibold">সর্বনিম্ন ৳১০০</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-[#07865F]" style={{ width: `${billProgressPct}%` }} />
                </div>
                <p className="text-slate-400">
                  {trackedParcelsCount < 200
                    ? `সর্বনিম্ন বিল পার হতে আরও ${200 - trackedParcelsCount}টি পার্সেল`
                    : 'মাসিক ন্যূনতম সীমা অতিক্রম করেছে'}
                </p>
              </div>

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">ট্র্যাক করা পার্সেল (এই মাসে)</span>
                  <span className="font-mono-num font-semibold">{trackedParcelsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">পার্সেল প্রতি</span>
                  <span className="font-mono-num font-semibold">৳০.৫০</span>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 text-[#07865F] font-bold flex justify-between">
                  <span>আপনি দেবেন</span>
                  <span className="font-mono-num">{formatBDT(estimatedBill)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Charts Row */}
      {(canViewFinancials || caps.canManageOrders) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {canViewFinancials && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
              <h3 className="text-sm font-bold text-[#172033] mb-4">দৈনিক বিক্রির গ্রাফ</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="বিক্রি" stroke="#07865F" fill="#13B981" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className={`${canViewFinancials ? '' : 'lg:col-span-2'} bg-white border border-[#E5E7EB] rounded-xl p-5`}>
            <h3 className="text-sm font-bold text-[#172033] mb-4">
              {canViewFinancials ? 'অর্ডার ও আনুমানিক লাভ' : 'দৈনিক অর্ডার সংখ্যা'}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey={canViewFinancials ? 'লাভ' : 'অর্ডার'} fill="#07865F" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Split: Recent Orders + Low Stock */}
      {(caps.canManageOrders || caps.canManageCourier || caps.canManageInventory) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {(caps.canManageOrders || caps.canManageCourier) && (
            <div className={`${caps.canManageInventory ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl overflow-hidden`}>
              <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">সাম্প্রতিক অর্ডার</h3>
                {caps.canManageOrders && (
                  <Link to="/dashboard/orders" className="text-xs font-semibold text-[#07865F] inline-flex items-center gap-1">
                    সব অর্ডার <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
              {orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  এখনো কোনো অর্ডার নেই। নতুন অর্ডার তৈরি করুন।
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                      <tr>
                        <th className="py-2.5 px-4">অর্ডার</th>
                        <th className="py-2.5 px-4">কাস্টমার</th>
                        <th className="py-2.5 px-4">স্ট্যাটাস</th>
                        {canViewFinancials && <th className="py-2.5 px-4 text-right">মোট</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {orders.slice(0, 6).map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono-num font-semibold text-[#07865F]">{o.orderNumber}</td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-xs">{o.customerName}</p>
                            <p className="text-[11px] text-slate-400">{o.district}</p>
                          </td>
                          <td className="py-2.5 px-4 text-xs font-medium">{o.status}</td>
                          {canViewFinancials && (
                            <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatBDT(o.totalAmount)}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {caps.canManageInventory && (
            <div className={`${caps.canManageOrders || caps.canManageCourier ? 'lg:col-span-4' : 'lg:col-span-12'} bg-white border border-[#E5E7EB] rounded-xl overflow-hidden`}>
              <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">কম স্টকের প্রোডাক্ট</h3>
                <Link to="/dashboard/products?tab=low_stock" className="text-xs font-semibold text-[#07865F]">
                  ইনভেন্টরি
                </Link>
              </div>
              {lowStockProducts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">সব প্রোডাক্টের স্টক পর্যাপ্ত রয়েছে।</div>
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {lowStockProducts.slice(0, 5).map((p) => (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-400">SKU: {p.sku}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-amber-700 shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5" /> {p.stockQty}টি
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
