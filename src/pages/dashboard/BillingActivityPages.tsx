import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  Receipt,
  Wallet,
  Coins,
  MessageSquare,
  PhoneCall,
  Sparkles,
  Plus,
  X,
  Info,
  History,
} from 'lucide-react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { AuditLog } from '../../types';
import { createSafeId, formatBDT, formatDateBD } from '../../lib/formatters';
import { getMemberCapabilities } from '../../lib/permissions';

interface SubscriptionDoc {
  id: string;
  storeId: string;
  ownerUid: string;
  plan: string;
  billingCycle: string;
  amount: number;
  status: string;
  createdAt?: { toDate: () => Date };
}

interface PaymentDoc {
  id: string;
  storeId: string;
  ownerUid: string;
  amount: number;
  gateway: 'bkash' | 'nagad' | 'sslcommerz';
  txRef: string;
  purpose: string;
  status: string;
  createdAt?: { toDate: () => Date };
}

interface WalletTxDoc {
  id: string;
  storeId: string;
  type: 'credit' | 'debit';
  category: string;
  txRef: string;
  note: string;
  amount: number;
  balanceAfter: number;
  createdAt?: { toDate: () => Date };
}

// 1. ক্রেডিট ও ব্যালেন্স (/dashboard/credits?tab=sms|call|ai)
export const CreditsPage: React.FC = () => {
  const { activeStore, currentMember, user, refreshStores } = useAuth();
  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as 'sms' | 'call' | 'ai') || 'sms';
  const [tab, setTab] = useState<'sms' | 'call' | 'ai'>(
    ['sms', 'call', 'ai'].includes(initialTab) ? initialTab : 'sms'
  );
  const [buyingId, setBuyingId] = useState<string | null>(null);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'sms' || t === 'call' || t === 'ai') {
      setTab(t);
    }
  }, [searchParams]);

  const selectTab = (t: 'sms' | 'call' | 'ai') => {
    setTab(t);
    setSearchParams({ tab: t }, { replace: true });
  };

  const packs: Record<'sms' | 'call' | 'ai', { id: string; title: string; units: number; price: number; desc: string }[]> = {
    sms: [
      { id: 'sms_200', title: '২০০ SMS প্যাক', units: 200, price: 100, desc: 'অর্ডার কনফার্মেশন ও কুরিয়ার ট্র্যাকিং মেসেজ (৳০.৫০/SMS)' },
      { id: 'sms_1000', title: '১,০০০ SMS প্যাক', units: 1000, price: 450, desc: 'নন-মাস্কিং দ্রুত ডেলিভারি SMS (৳০.৪৫/SMS)' },
      { id: 'sms_5000', title: '৫,০০০ SMS প্যাক', units: 5000, price: 2000, desc: 'বড় ভলিউম ও প্রমোশনাল মেসেজিং (৳০.৪০/SMS)' },
    ],
    call: [
      { id: 'call_100', title: '১০০ অটো কল প্যাক', units: 100, price: 120, desc: 'IVR অটো কনফার্মেশন কল (প্রতি কল ৳১.২০)' },
      { id: 'call_500', title: '৫০০ অটো কল প্যাক', units: 500, price: 500, desc: 'ব্যবসায়িক ভলিউম প্যাক (প্রতি কল ৳১.০০)' },
      { id: 'call_2000', title: '২,০০০ অটো কল প্যাক', units: 2000, price: 1800, desc: 'এন্টারপ্রাইজ ভয়েস কল (প্রতি কল ৳০.৯০)' },
    ],
    ai: [
      { id: 'ai_500', title: '৫০০ AI ক্রেডিট', units: 500, price: 150, desc: 'Alo AI অর্ডার পার্সিং ও স্মার্ট রিপ্লাই' },
      { id: 'ai_2000', title: '২,০০০ AI ক্রেডিট', units: 2000, price: 500, desc: 'বিজনেস অটোমেশন ও ইনবক্স অ্যাসিস্ট্যান্ট' },
      { id: 'ai_10000', title: '১০,০০০ AI ক্রেডিট', units: 10000, price: 2000, desc: 'আনলিমিটেড AI বিজনেস বিশ্লেষণ' },
    ],
  };

  const handleBuyPack = async (pack: { id: string; title: string; units: number; price: number }) => {
    if (!activeStore) return;
    if (!caps.isOwner) {
      showToast('শুধুমাত্র দোকানের মালিক ওয়ালেট থেকে ক্রেডিট কিনতে পারবেন।', 'error');
      return;
    }
    const balance = activeStore.walletBalance || 0;
    if (balance < pack.price) {
      showToast('ওয়ালেট ব্যালেন্স অপর্যাপ্ত', 'error', `প্রথমে ডিপোজিট পেজ থেকে কমপক্ষে ${formatBDT(pack.price)} জমা করুন।`);
      return;
    }

    setBuyingId(pack.id);
    try {
      const fieldName = tab === 'sms' ? 'smsCredits' : tab === 'call' ? 'callCredits' : 'aiCredits';
      const nextBalance = balance - pack.price;

      await updateDoc(doc(db, 'stores', activeStore.id), {
        walletBalance: increment(-pack.price),
        [fieldName]: increment(pack.units),
        updatedAt: serverTimestamp(),
      });

      const txId = createSafeId('wtx');
      await setDoc(doc(db, 'stores', activeStore.id, 'wallet_transactions', txId), {
        id: txId,
        storeId: activeStore.id,
        type: 'debit',
        category: `${tab.toUpperCase()} ক্রেডিট ক্রয়`,
        txRef: txId.toUpperCase(),
        note: `${pack.title} (${pack.units} ইউনিট)`,
        amount: pack.price,
        balanceAfter: nextBalance,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await refreshStores();
      showToast(`${pack.title} সফলভাবে যুক্ত হয়েছে!`, 'success');
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">ক্রেডিট ও ব্যালেন্স</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            এসএমএস, অটো কল ও AI ক্রেডিট ব্যালেন্স দেখুন এবং ওয়ালেট থেকে প্যাক কিনুন
          </p>
        </div>
        <Link
          to="/dashboard/deposit"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
        >
          <Plus className="w-3.5 h-3.5" /> ওয়ালেটে ডিপোজিট করুন
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">এসএমএস ক্রেডিট</p>
            <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{activeStore?.smsCredits ?? 0}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-[#07865F] flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">কল ক্রেডিট</p>
            <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{activeStore?.callCredits ?? 0}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <PhoneCall className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">AI ক্রেডিট</p>
            <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{activeStore?.aiCredits ?? 0}</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['sms', 'এসএমএস ক্রেডিট'],
            ['call', 'কল ক্রেডিট'],
            ['ai', 'AI ক্রেডিট'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => selectTab(k)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
              tab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {packs[tab].map((pk) => (
          <div key={pk.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#07865F]">
                <Coins className="w-3.5 h-3.5" /> রিচার্জ প্যাক
              </span>
              <h3 className="text-base font-bold text-[#172033] mt-1">{pk.title}</h3>
              <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-2">{formatBDT(pk.price)}</p>
              <p className="text-xs text-slate-500 mt-2">{pk.desc}</p>
            </div>
            <button
              type="button"
              disabled={buyingId === pk.id || !caps.isOwner}
              onClick={() => handleBuyPack(pk)}
              className="mt-5 w-full py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg disabled:opacity-50"
            >
              {!caps.isOwner ? 'শুধুমাত্র মালিকের জন্য' : buyingId === pk.id ? 'প্রসেস হচ্ছে...' : 'ওয়ালেট থেকে কিনুন'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

// 2. অ্যাক্টিভিটি লগ (/dashboard/activity-log) — Screenshot 12
const ACTION_LABELS: Record<string, string> = {
  'order.created': 'নতুন অর্ডার তৈরি করেছে',
  'order.status_updated': 'অর্ডার স্ট্যাটাস পরিবর্তন করেছে',
  'order.deleted': 'অর্ডার ডিলিট করেছে',
  'product.created': 'নতুন প্রোডাক্ট যোগ করেছে',
  'auth.login': 'লগইন করেছে',
  'store.created': 'দোকান সাজানো শেষ / অ্যাকাউন্ট খোলা হয়েছে',
};

export const ActivityLogPage: React.FC = () => {
  const { user, activeStore } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'order' | 'product' | 'other'>('all');

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'audit_logs'),
      where('actorUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    return onSnapshot(
      q,
      (snap) => setLogs(snap.docs.map((d) => d.data() as AuditLog)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
    );
  }, [user?.uid]);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (filterType === 'order' && !l.action.startsWith('order')) return false;
      if (filterType === 'product' && !l.action.startsWith('product')) return false;
      if (filterType === 'other' && (l.action.startsWith('order') || l.action.startsWith('product'))) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          (l.actorName || '').toLowerCase().includes(q) ||
          (l.action || '').toLowerCase().includes(q) ||
          (l.target || '').toLowerCase().includes(q) ||
          (l.details || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, filterType, search]);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      {/* Top search + filter bar */}
      <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="স্টাফের নাম দিয়ে খুঁজুন"
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
          />
        </div>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as typeof filterType)}
            className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold bg-white"
          >
            <option value="all">ফিল্টার: সব কাজ</option>
            <option value="order">অর্ডার সংক্রান্ত</option>
            <option value="product">প্রোডাক্ট সংক্রান্ত</option>
            <option value="other">সিস্টেম ও অন্যান্য</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">কে করেছে</th>
              <th className="py-3 px-4 font-semibold">কী করেছে</th>
              <th className="py-3 px-4 font-semibold">কীসের উপর</th>
              <th className="py-3 px-4 font-semibold text-right">কখন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-16 text-center text-slate-400">
                  <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  এখনো কোনো অ্যাক্টিভিটি লগ নেই
                </td>
              </tr>
            ) : (
              filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {(log.actorName || 'S').charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-bold text-[#172033]">{log.actorName || 'মালিক'}</p>
                        <p className="text-[11px] text-slate-400">{activeStore?.name || 'সব দোকান'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#172033]">{ACTION_LABELS[log.action] || log.action}</p>
                    {log.details && <p className="text-[11px] text-slate-500 mt-0.5">{log.details}</p>}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#172033]">{log.target || '-'}</p>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-500 font-mono-num">
                    {log.createdAt ? formatDateBD(log.createdAt) : 'আজ'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 3. ইনভয়েস (/dashboard/invoices) — Screenshot 13
export const InvoicesPage: React.FC = () => {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState<SubscriptionDoc[]>([]);
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | 'due' | 'paid' | 'cancelled'>('all');

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'subscriptions'),
      where('ownerUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => setInvoices(snap.docs.map((d) => d.data() as SubscriptionDoc)),
      () => {}
    );
  }, [user?.uid]);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusTab === 'due' && inv.status !== 'pending' && inv.status !== 'due') return false;
      if (statusTab === 'paid' && inv.status !== 'active' && inv.status !== 'paid') return false;
      if (statusTab === 'cancelled' && inv.status !== 'cancelled') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return inv.id.toLowerCase().includes(q) || inv.plan.toLowerCase().includes(q);
      }
      return true;
    });
  }, [invoices, statusTab, search]);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="বিল নম্বর দিয়ে খুঁজুন"
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
          />
        </div>
        <div className="inline-flex border border-[#E5E7EB] rounded-lg p-0.5 text-xs">
          {(
            [
              ['all', 'সব'],
              ['due', 'বাকি'],
              ['paid', 'পরিশোধিত'],
              ['cancelled', 'ক্যানসেল'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusTab(k)}
              className={`px-3 py-1 rounded-md font-semibold ${
                statusTab === k ? 'bg-slate-100 text-[#172033]' : 'text-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">ইনভয়েস</th>
              <th className="py-3 px-4 font-semibold">বিলের তারিখ</th>
              <th className="py-3 px-4 font-semibold">টাকা</th>
              <th className="py-3 px-4 font-semibold text-right">স্ট্যাটাস</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-16 text-center">
                  <span className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] inline-flex items-center justify-center mb-2">
                    <Receipt className="w-5 h-5" />
                  </span>
                  <p className="text-sm font-bold text-[#172033]">এখনো কোনো বিল হয়নি</p>
                  <p className="text-xs text-slate-500 mt-1">
                    প্রথম বিল আসবে সাইনআপের এক মাস পরে, আপনার বিলিং তারিখে।
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-3 px-4 font-mono-num font-bold text-[#172033]">
                    {inv.id.toUpperCase()} ({inv.plan})
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-500">{formatDateBD(inv.createdAt)}</td>
                  <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{formatBDT(inv.amount)}</td>
                  <td className="py-3 px-4 text-right">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#07865F] font-semibold">
                      {inv.status === 'active' ? 'পরিশোধিত' : inv.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 4. ডিপোজিট (/dashboard/deposit) — Screenshot 14
export const DepositPage: React.FC = () => {
  const { user, activeStore, refreshStores } = useAuth();
  const { showToast } = useToast();

  const [payments, setPayments] = useState<PaymentDoc[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState('500');
  const [gateway, setGateway] = useState<'bkash' | 'nagad' | 'sslcommerz'>('bkash');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'payments'),
      where('ownerUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => setPayments(snap.docs.map((d) => d.data() as PaymentDoc)),
      () => {}
    );
  }, [user?.uid]);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !user) return;
    const num = Math.max(10, Number(amount) || 0);
    setSubmitting(true);
    try {
      const resp = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gateway, amount: num, purpose: 'wallet_deposit' }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'পেমেন্ট তৈরি ব্যর্থ');

      const payId = createSafeId('pay');
      await setDoc(doc(db, 'payments', payId), {
        id: payId,
        storeId: activeStore.id,
        ownerUid: user.uid,
        amount: num,
        gateway,
        txRef: data.txRef,
        purpose: 'ওয়ালেট ডিপোজিট',
        status: data.verifiedByGateway ? 'verified' : 'sandbox_demo',
        createdAt: serverTimestamp(),
      });

      const nextBalance = (activeStore.walletBalance || 0) + num;
      await updateDoc(doc(db, 'stores', activeStore.id), {
        walletBalance: increment(num),
        updatedAt: serverTimestamp(),
      });

      const wtxId = createSafeId('wtx');
      await setDoc(doc(db, 'stores', activeStore.id, 'wallet_transactions', wtxId), {
        id: wtxId,
        storeId: activeStore.id,
        type: 'credit',
        category: 'ডিপোজিট',
        txRef: data.txRef,
        note: `${gateway.toUpperCase()} এর মাধ্যমে ডিপোজিট`,
        amount: num,
        balanceAfter: nextBalance,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await refreshStores();
      setModalOpen(false);
      showToast(`${formatBDT(num)} ডিপোজিট সফল হয়েছে!`, 'success', data.notice);
    } catch (err) {
      showToast('ডিপোজিট ব্যর্থ হয়েছে', 'error', err instanceof Error ? err.message : '');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 text-xs text-amber-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>bKash, Nagad বা SSLCommerz কী না থাকলে Sandbox Demo হিসেবে ডিপোজিট রেকর্ড হবে।</span>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
        >
          <Plus className="w-3.5 h-3.5" /> ডিপোজিট করুন
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">তারিখ</th>
                <th className="py-3 px-4 font-semibold">কিসের জন্য</th>
                <th className="py-3 px-4 font-semibold">মাধ্যম</th>
                <th className="py-3 px-4 font-semibold">TrxID</th>
                <th className="py-3 px-4 font-semibold text-right">টাকা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center">
                    <span className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] inline-flex items-center justify-center mb-2">
                      <Wallet className="w-5 h-5" />
                    </span>
                    <p className="text-sm font-bold text-[#172033]">এখনো কোনো পেমেন্ট নেই</p>
                    <p className="text-xs text-slate-500 mt-1">
                      ডিপোজিট বা ক্রেডিট কিনলে প্রতিটি পেমেন্ট এখানে দেখাবে।
                    </p>
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono-num text-slate-500">{formatDateBD(p.createdAt)}</td>
                    <td className="py-3 px-4 font-semibold text-[#172033]">{p.purpose}</td>
                    <td className="py-3 px-4 uppercase font-semibold">{p.gateway}</td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">{p.txRef}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[#07865F]">
                      {formatBDT(p.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">ওয়ালেটে টাকা ডিপোজিট করুন</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleDeposit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">পরিমাণ (৳ BDT) *</label>
                <input
                  type="number"
                  min="10"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">পেমেন্ট মাধ্যম</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['bkash', 'nagad', 'sslcommerz'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGateway(g)}
                      className={`py-2 rounded-lg font-semibold uppercase border ${
                        gateway === g
                          ? 'bg-[#07865F] text-white border-[#07865F]'
                          : 'bg-white border-[#E5E7EB] text-slate-600'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#07865F] text-white rounded-lg font-semibold disabled:opacity-50"
                >
                  {submitting ? 'প্রসেস হচ্ছে...' : 'ডিপোজিট নিশ্চিত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// 5. লেনদেন (/dashboard/wallet-transactions) — Screenshot 15
export const WalletTransactionsPage: React.FC = () => {
  const { activeStore } = useAuth();
  const [txs, setTxs] = useState<WalletTxDoc[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'credit' | 'debit'>('all');

  useEffect(() => {
    if (!activeStore?.id) return;
    return onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'wallet_transactions'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setTxs(snap.docs.map((d) => d.data() as WalletTxDoc)),
      () => {}
    );
  }, [activeStore?.id]);

  const counts = useMemo(() => {
    return {
      all: txs.length,
      credit: txs.filter((t) => t.type === 'credit').length,
      debit: txs.filter((t) => t.type === 'debit').length,
    };
  }, [txs]);

  const filtered = useMemo(() => {
    return txs.filter((t) => {
      if (tab === 'credit' && t.type !== 'credit') return false;
      if (tab === 'debit' && t.type !== 'debit') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.txRef.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [txs, tab, search]);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="TrxID, বিল নম্বর বা নোট"
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
          />
        </div>
        <div className="inline-flex border border-[#E5E7EB] rounded-lg p-0.5 text-xs">
          {(
            [
              ['all', `সব ${counts.all}`],
              ['credit', `জমা ${counts.credit}`],
              ['debit', `খরচ ${counts.debit}`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1 rounded-md font-semibold ${
                tab === k ? 'bg-slate-100 text-[#172033]' : 'text-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">ট্রানজেকশন</th>
              <th className="py-3 px-4 font-semibold text-[#07865F]">তারিখ ↓</th>
              <th className="py-3 px-4 font-semibold">ধরন ⇅</th>
              <th className="py-3 px-4 font-semibold">টাকা ⇅</th>
              <th className="py-3 px-4 font-semibold text-right">ব্যালেন্স ⇅</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-16 text-center">
                  <span className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] inline-flex items-center justify-center mb-2">
                    <Wallet className="w-5 h-5" />
                  </span>
                  <p className="text-sm font-bold text-[#172033]">এখনো কোনো লেনদেন নেই</p>
                  <p className="text-xs text-slate-500 mt-1">
                    ডিপোজিট করলে বিল আর ক্রেডিট কেনা এখান থেকে করা যাবে।
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4">
                    <p className="font-mono-num font-bold text-[#172033]">{t.txRef}</p>
                    <p className="text-[11px] text-slate-500">{t.note}</p>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-500">{formatDateBD(t.createdAt)}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        t.type === 'credit' ? 'bg-emerald-50 text-[#07865F]' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {t.type === 'credit' ? 'জমা' : 'খরচ'} ({t.category})
                    </span>
                  </td>
                  <td
                    className={`py-3 px-4 font-mono-num font-bold ${
                      t.type === 'credit' ? 'text-[#07865F]' : 'text-red-600'
                    }`}
                  >
                    {t.type === 'credit' ? '+' : '-'}
                    {formatBDT(t.amount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold">{formatBDT(t.balanceAfter)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
