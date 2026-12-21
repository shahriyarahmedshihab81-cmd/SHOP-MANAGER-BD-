import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Store, CreditCard, Headphones, FileText, Lock } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { AuditLog, PlanId, Store as StoreType, SupportTicket } from '../../types';
import { formatBDT, formatDateBD } from '../../lib/formatters';
import { BrandLogo } from '../../components/BrandLogo';

interface PaymentRecord {
  id: string;
  storeId: string;
  amount: number;
  gateway: string;
  purpose: string;
  status: string;
  createdAt?: { toDate: () => Date };
}

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'stores' | 'tickets' | 'payments' | 'logs'>('stores');
  const [stores, setStores] = useState<StoreType[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const onErr = (err: Error) => {
      console.error('SuperAdmin listener error:', err);
      showToast('ডেটা লোড করতে সমস্যা হয়েছে', 'error', err.message);
    };
    const u1 = onSnapshot(
      query(collection(db, 'stores'), orderBy('createdAt', 'desc'), limit(50)),
      (s) => setStores(s.docs.map((d) => d.data() as StoreType)),
      onErr
    );
    const u2 = onSnapshot(
      query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc'), limit(50)),
      (s) => setTickets(s.docs.map((d) => d.data() as SupportTicket)),
      onErr
    );
    const u3 = onSnapshot(
      query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(50)),
      (s) => setPayments(s.docs.map((d) => d.data() as PaymentRecord)),
      onErr
    );
    const u4 = onSnapshot(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(50)),
      (s) => setLogs(s.docs.map((d) => d.data() as AuditLog)),
      onErr
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [isSuperAdmin, showToast]);

  const handleUpdateStorePlan = async (store: StoreType, nextPlan: PlanId) => {
    setUpdatingId(store.id);
    try {
      await updateDoc(doc(db, 'stores', store.id), {
        plan: nextPlan,
        updatedAt: serverTimestamp(),
      });
      setStores((prev) => prev.map((item) => (item.id === store.id ? { ...item, plan: nextPlan } : item)));
      showToast(`${store.name}-এর প্ল্যান (${nextPlan}) আপডেট হয়েছে।`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'অজানা ত্রুটি';
      showToast('প্ল্যান আপডেট করা যায়নি', 'error', msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateSubscriptionStatus = async (
    store: StoreType,
    nextStatus: StoreType['subscriptionStatus']
  ) => {
    setUpdatingId(store.id);
    try {
      await updateDoc(doc(db, 'stores', store.id), {
        subscriptionStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setStores((prev) =>
        prev.map((item) => (item.id === store.id ? { ...item, subscriptionStatus: nextStatus } : item))
      );
      showToast(`${store.name}-এর সাবস্ক্রিপশন স্ট্যাটাস (${nextStatus}) আপডেট হয়েছে।`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'অজানা ত্রুটি';
      showToast('সাবস্ক্রিপশন স্ট্যাটাস আপডেট করা যায়নি', 'error', msg);
    } finally {
      setUpdatingId(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-6 text-center">
        <Lock className="w-12 h-12 text-red-500 mb-3" />
        <h1 className="text-lg font-bold text-[#172033]">অ্যাক্সেস অনুমোদিত নয়</h1>
        <p className="text-xs text-slate-500 mt-1">এই প্যানেলটি শুধুমাত্র প্ল্যাটফর্ম Super Admin-এর জন্য সংরক্ষিত।</p>
        <Link to="/dashboard" className="mt-4 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg">
          ড্যাশবোর্ডে ফিরে যান
        </Link>
      </div>
    );
  }

  const totalRevenue = payments.reduce((s, p) => s + (p.amount || 0), 0);

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#172033]">
      <header className="bg-[#101A2E] text-white px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo variant="light" />
          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[11px] font-bold rounded flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> Super Admin Console
          </span>
        </div>
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5" /> মার্চেন্ট ড্যাশবোর্ড
        </Link>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Global KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-[#07865F]" /> মোট মার্চেন্ট স্টোর
            </p>
            <p className="text-2xl font-bold font-mono-num mt-1">{stores.length}</p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-[#07865F]" /> সাবস্ক্রিপশন আয়
            </p>
            <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">{formatBDT(totalRevenue)}</p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Headphones className="w-3.5 h-3.5 text-amber-600" /> ওপেন সাপোর্ট টিকেট
            </p>
            <p className="text-2xl font-bold font-mono-num mt-1">
              {tickets.filter((t) => t.status === 'open').length}
            </p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-slate-500" /> সাম্প্রতিক অডিট লগ
            </p>
            <p className="text-2xl font-bold font-mono-num mt-1">{logs.length}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['stores', `মার্চেন্ট স্টোর (${stores.length})`],
              ['tickets', `সাপোর্ট টিকেট (${tickets.length})`],
              ['payments', `পেমেন্ট লগ (${payments.length})`],
              ['logs', `অডিট লগ (${logs.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
                tab === k ? 'bg-[#101A2E] text-white' : 'bg-white border border-[#E5E7EB]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Stores Tab */}
        {tab === 'stores' && (
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">দোকান ও স্লাগ</th>
                    <th className="py-3 px-3 font-semibold">মোবাইল</th>
                    <th className="py-3 px-3 font-semibold">প্ল্যান</th>
                    <th className="py-3 px-3 font-semibold">সাবস্ক্রিপশন স্ট্যাটাস</th>
                    <th className="py-3 px-4 font-semibold">তৈরির তারিখ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {stores.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4">
                        <p className="font-bold">{s.name}</p>
                        <p className="text-[11px] font-mono-num text-slate-400">/{s.slug}</p>
                      </td>
                      <td className="py-3 px-3 font-mono-num">{s.phone}</td>
                      <td className="py-3 px-3">
                        <select
                          disabled={updatingId === s.id}
                          value={s.plan || 'free_trial'}
                          onChange={(e) => handleUpdateStorePlan(s, e.target.value as PlanId)}
                          className="px-2 py-1 border border-[#E5E7EB] rounded bg-white disabled:opacity-50"
                        >
                          <option value="free_trial">free_trial</option>
                          <option value="starter">starter</option>
                          <option value="business">business</option>
                          <option value="enterprise">enterprise</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          disabled={updatingId === s.id}
                          value={s.subscriptionStatus || 'trial'}
                          onChange={(e) =>
                            handleUpdateSubscriptionStatus(s, e.target.value as StoreType['subscriptionStatus'])
                          }
                          className="px-2 py-1 border border-[#E5E7EB] rounded bg-white disabled:opacity-50"
                        >
                          <option value="trial">trial</option>
                          <option value="active">active</option>
                          <option value="expired">expired</option>
                          <option value="suspended">suspended</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-500">{formatDateBD(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tickets Tab */}
        {tab === 'tickets' && (
          <div className="space-y-3">
            {tickets.map((t) => (
              <div key={t.id} className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-sm">
                    {t.subject} <span className="text-slate-400 font-normal">({t.storeName || t.storeId})</span>
                  </p>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{t.status}</span>
                </div>
                <p className="text-slate-600">{t.message}</p>
                <div className="flex gap-2 pt-2">
                  <input
                    value={replyMap[t.id] ?? t.adminReply ?? ''}
                    onChange={(e) => setReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="সমাধানের উত্তর লিখুন..."
                    className="flex-1 px-3 py-1.5 border border-[#E5E7EB] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'support_tickets', t.id), {
                        adminReply: replyMap[t.id] ?? '',
                        status: 'resolved',
                        updatedAt: serverTimestamp(),
                      });
                      showToast('টিকেট সমাধান ও উত্তর সেভ হয়েছে।', 'success');
                    }}
                    className="px-3.5 py-1.5 bg-[#07865F] text-white font-semibold rounded-lg"
                  >
                    উত্তর ও Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Payments Tab */}
        {tab === 'payments' && (
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold">স্টোর ID</th>
                  <th className="py-3 px-3 font-semibold">গেটওয়ে</th>
                  <th className="py-3 px-3 font-semibold">উদ্দেশ্য</th>
                  <th className="py-3 px-3 font-semibold">পরিমাণ</th>
                  <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono-num">{formatDateBD(p.createdAt)}</td>
                    <td className="py-2.5 px-3 font-mono-num">{p.storeId}</td>
                    <td className="py-2.5 px-3 uppercase">{p.gateway}</td>
                    <td className="py-2.5 px-3">{p.purpose}</td>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-[#07865F]">{formatBDT(p.amount)}</td>
                    <td className="py-2.5 px-4">{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Audit Logs Tab */}
        {tab === 'logs' && (
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold">ব্যবহারকারী</th>
                  <th className="py-3 px-3 font-semibold">অ্যাকশন</th>
                  <th className="py-3 px-3 font-semibold">টার্গেট</th>
                  <th className="py-3 px-4 font-semibold">বিস্তারিত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-4 font-mono-num">{formatDateBD(l.createdAt)}</td>
                    <td className="py-2.5 px-3">{l.actorName || l.actorUid}</td>
                    <td className="py-2.5 px-3 font-mono-num font-semibold">{l.action}</td>
                    <td className="py-2.5 px-3">{l.target || '-'}</td>
                    <td className="py-2.5 px-4 text-slate-500">{l.details || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
};
