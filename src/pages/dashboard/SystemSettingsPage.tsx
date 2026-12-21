import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Code2,
  CreditCard,
  Headphones,
  Plus,
  Trash2,
  Send,
  CheckCircle2,
  PlaySquare,
  X,
  Info,
  Store as StoreIcon,
  Tag,
  Users,
  Truck,
  Phone,
  PhoneCall,
  MessageSquare,
  Plug,
  KeyRound,
  ChevronRight,
  ChevronDown,
  Search,
  MoreVertical,
  Copy,
  Lock,
  RefreshCw,
  BookOpen,
  ArrowLeft,
  Pencil,
  Sparkles,
  ShoppingBag,
  Globe,
  History,
  ExternalLink,
  Edit3,
  Link2,
  Upload,
  Camera,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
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
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { ConnectedWebsiteRecord, PlanId, SmsLogRecord, Store, SupportTicket } from '../../types';
import { createSafeId, createStoreSlug, formatBDT, formatDateBD, normalizeBDPhone } from '../../lib/formatters';
import { syncAllPublicProducts, syncPublicStoreDoc } from '../../lib/storeSync';
import { compressImageFile } from '../../lib/imageUtils';

const DEVELOPER_FAQS: Array<{ q: string; a: string }> = [
  {
    q: 'API কী দিয়ে কী করা যায়?',
    a: 'API কী ব্যবহার করে আপনি আপনার নিজস্ব ওয়েবসাইট, WooCommerce, Shopify বা কাস্টম ERP সফটওয়্যার থেকে সরাসরি অর্ডার পাঠাতে, অর্ডারের অবস্থা দেখতে এবং প্রোডাক্টের স্টক আপডেট করতে পারবেন।',
  },
  {
    q: 'কী আবার দেখা যায় না কেন?',
    a: 'নিরাপত্তার স্বার্থে API কী তৈরি করার পর শুধুমাত্র একবারই সম্পূর্ণ কী দেখানো হয় এবং ডাটাবেসে মাস্ক করা অংশ সংরক্ষিত থাকে। আগের কী ভুলে গেলে পুরনো কী ডিলিট করে নতুন কী তৈরি করুন।',
  },
  {
    q: 'কী অন্য কারো হাতে গেলে?',
    a: 'সাথে সাথে তালিকা থেকে সেই API কীটি নিষ্ক্রিয় বা ডিলিট করে দিন এবং নতুন একটি API কী তৈরি করে আপনার সাইটে আপডেট করুন।',
  },
  {
    q: 'Webhook কী?',
    a: 'Webhook হলো স্বয়ংক্রিয় নোটিফিকেশন সিস্টেম—অর্ডার কনফার্ম, পার্সেল বুক, ডেলিভারি বা রিটার্ন হলেই ShopManager BD আপনার দেওয়া URL-এ রিয়েল-টাইম ডেটা পাঠিয়ে দেবে।',
  },
  {
    q: 'Webhook "নিজে থেকে বন্ধ" দেখাচ্ছে',
    a: 'আপনার রিমোট সার্ভার পরপর কয়েকবার HTTP 200 OK সাড়া না দিলে সিস্টেম Webhook টি সাময়িকভাবে বিরতিতে রাখে। সাইটের এন্ডপয়েন্ট ঠিক করে "টেস্ট" বাটনে ক্লিক করে পুনরায় চালু করুন।',
  },
];

// 1. Developer Console (API Keys & SSRF-Safe Webhooks — matches image_6c3aa85f.png)
export const DeveloperPage: React.FC = () => {
  const { activeStore } = useAuth();
  const { apiKeys, webhooks } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyLabel, setKeyLabel] = useState('');
  const [keyPermissions, setKeyPermissions] = useState<string[]>(['orders:write', 'orders:read', 'products:read']);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState('');

  const [whModalOpen, setWhModalOpen] = useState(false);
  const [whUrl, setWhUrl] = useState('');
  const [whSecret, setWhSecret] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>(['order.created', 'order.status_updated', 'parcel.booked']);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string>('');

  const [docsOpen, setDocsOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const apiBaseUrl = `${window.location.origin}/api/v1`;
  const activeKeyCount = apiKeys.filter((k) => k.active).length;
  const activeWebhookCount = webhooks.filter((w) => w.active).length;

  const togglePermission = (perm: string) => {
    setKeyPermissions((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const toggleWebhookEvent = (ev: string) => {
    setWhEvents((prev) => (prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]));
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !keyLabel.trim()) return;
    const id = createSafeId('key');
    const rawKey = `smbd_live_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    const maskedKey = `${rawKey.slice(0, 14)}••••••${rawKey.slice(-4)}`;
    await setDoc(doc(db, 'stores', activeStore.id, 'api_keys', id), {
      id,
      storeId: activeStore.id,
      label: keyLabel.trim(),
      maskedKey,
      permissions: keyPermissions.length > 0 ? keyPermissions : ['orders:read'],
      active: true,
      lastUsed: 'এখনো ব্যবহৃত হয়নি',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewlyCreatedKey(rawKey);
    setKeyLabel('');
    setKeyModalOpen(false);
    showToast('নতুন API কী তৈরি হয়েছে!', 'success');
  };

  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !whUrl.trim()) return;
    const id = createSafeId('wh');
    await setDoc(doc(db, 'stores', activeStore.id, 'webhooks', id), {
      id,
      storeId: activeStore.id,
      url: whUrl.trim(),
      secretHint: whSecret ? `${whSecret.slice(0, 4)}****` : 'auto',
      events: whEvents.length > 0 ? whEvents : ['order.created'],
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setWhUrl('');
    setWhSecret('');
    setWhModalOpen(false);
    showToast('ওয়েবহুক যুক্ত হয়েছে।', 'success');
  };

  const handleTestWebhook = async (whId: string, url: string) => {
    setTestingId(whId);
    setTestResult('');
    try {
      const resp = await fetch('/api/webhooks/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, event: 'order.created' }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setTestResult(`ত্রুটি: ${data.error}`);
        showToast('Webhook টেস্ট ব্যর্থ', 'error', data.error);
      } else {
        setTestResult(
          data.delivered
            ? `সফল! HTTP Status ${data.statusCode} · Signature: ${String(data.signature).slice(0, 16)}...`
            : `রিমোট সার্ভার সাড়া দেয়নি (${data.error || `Status ${data.statusCode}`})`
        );
        if (activeStore) {
          await updateDoc(doc(db, 'stores', activeStore.id, 'webhooks', whId), {
            lastStatus: data.statusCode || 0,
            updatedAt: serverTimestamp(),
          });
        }
        showToast(data.delivered ? 'Webhook টেস্ট সফল হয়েছে!' : 'Webhook সাড়া দেয়নি', data.delivered ? 'success' : 'info');
      }
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteKey = async (id: string, label: string) => {
    if (!activeStore) return;
    const ok = await confirmAction({
      title: 'API কী ডিলিট করবেন?',
      message: `"${label}" কী ডিলিট করলে এই কী দিয়ে কোনো রিকোয়েস্ট আর কাজ করবে না।`,
      confirmLabel: 'ডিলিট করুন',
      danger: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'stores', activeStore.id, 'api_keys', id));
    showToast('API কী মুছে ফেলা হয়েছে।', 'info');
  };

  return (
    <div className="space-y-5">
      {/* Top Action Row */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/dashboard/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> সেটিংস
        </Link>
        <button
          type="button"
          onClick={() => setDocsOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold text-[#172033]"
        >
          <BookOpen className="w-3.5 h-3.5 text-slate-600" /> API ডকুমেন্টেশন
        </button>
      </div>

      {/* Top Row: API Endpoint + 2 KPI Cards */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#172033]">
            <Link2 className="w-3.5 h-3.5 text-slate-500" /> API ঠিকানা
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2 py-0.5 bg-emerald-50 text-[#07865F] rounded text-[11px] font-bold font-mono-num">
                API
              </span>
              <code className="text-xs font-mono-num text-[#172033] truncate">{apiBaseUrl}</code>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(apiBaseUrl);
                showToast('API ঠিকানা কপি হয়েছে!', 'success');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded text-xs font-semibold text-slate-700 shrink-0"
            >
              <Copy className="w-3 h-3" /> কপি
            </button>
          </div>
          <p className="text-[11px] text-slate-400">সব API অনুরোধ এই ঠিকানা দিয়ে শুরু হয়</p>
        </div>

        <div className="lg:col-span-4 grid grid-cols-2 gap-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-start justify-between">
            <div>
              <p className="text-xs text-slate-500">চালু API কী</p>
              <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{activeKeyCount}</p>
              <p className="text-[11px] text-slate-400 mt-1">মোট {apiKeys.length} টার মধ্যে</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </span>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-start justify-between">
            <div>
              <p className="text-xs text-slate-500">চালু webhook</p>
              <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{activeWebhookCount}</p>
              <p className="text-[11px] text-slate-400 mt-1">মোট {webhooks.length} টার মধ্যে</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <Code2 className="w-4 h-4" />
            </span>
          </div>
        </div>
      </div>

      {/* Newly Generated API Key Banner */}
      {newlyCreatedKey && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-[#07865F]">নতুন API কী তৈরি হয়েছে (এখনই কপি করে নিরাপদে রাখুন, পরে আর সম্পূর্ণ দেখা যাবে না):</p>
            <p className="font-mono-num font-semibold text-[#172033] mt-1 select-all break-all">{newlyCreatedKey}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(newlyCreatedKey);
                showToast('API কী কপি হয়েছে!', 'success');
              }}
              className="px-3 py-1.5 bg-[#07865F] text-white font-semibold rounded-lg inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> কপি করুন
            </button>
            <button
              type="button"
              onClick={() => setNewlyCreatedKey('')}
              className="p-1.5 text-slate-500 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content + FAQ Sidebar */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* API Keys Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB]">
              <div>
                <h3 className="text-sm font-bold text-[#172033]">API কী</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  নিজের সফটওয়্যার থেকে অর্ডার, প্রোডাক্ট আর স্টক পড়তে বা পাঠাতে
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKeyModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" /> নতুন কী তৈরি করুন
              </button>
            </div>

            {apiKeys.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mx-auto">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-[#172033]">কোনো API কী নেই</p>
                <p className="text-[11px] text-slate-500">
                  নিজের সাইট বা সফটওয়্যার এখানে অর্ডার পাঠাতে চাইলে একটি কী তৈরি করুন।
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500">
                    <tr>
                      <th className="py-2.5 px-5 font-semibold">নাম</th>
                      <th className="py-2.5 px-3 font-semibold">পারমিশন</th>
                      <th className="py-2.5 px-3 font-semibold">শেষ ব্যবহার</th>
                      <th className="py-2.5 px-3 font-semibold">স্ট্যাটাস</th>
                      <th className="py-2.5 px-5 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {apiKeys.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <p className="font-bold text-[#172033]">{k.label}</p>
                          <p className="font-mono-num text-[11px] text-slate-400">{k.maskedKey}</p>
                        </td>
                        <td className="py-3 px-3 text-[11px] text-slate-600">
                          {(k.permissions || ['orders:write', 'products:read']).join(', ')}
                        </td>
                        <td className="py-3 px-3 text-[11px] text-slate-500">
                          {k.lastUsed || formatDateBD(k.createdAt)}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#172033]">
                            <span className={`w-1.5 h-1.5 rounded-full ${k.active ? 'bg-[#07865F]' : 'bg-slate-400'}`} />
                            {k.active ? 'অ্যাক্টিভ' : 'বন্ধ'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteKey(k.id, k.label)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="ডিলিট করুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Webhooks Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB]">
              <div>
                <h3 className="text-sm font-bold text-[#172033]">ওয়েবহুক</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  অর্ডার আর ট্র্যাকিংয়ের খবর নিজে থেকে আপনার সাইটে পাঠাতে
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWhModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" /> ওয়েবহুক যোগ করুন
              </button>
            </div>

            {testResult && (
              <div className="mx-5 mt-3 p-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-mono-num">
                {testResult}
              </div>
            )}

            {webhooks.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mx-auto">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-[#172033]">কোনো ওয়েবহুক নেই</p>
                <p className="text-[11px] text-slate-500">
                  অর্ডার ও ট্র্যাকিংয়ের খবর আপনার সাইটে পেতে সাইটের একটি লিংক যোগ করুন।
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500">
                    <tr>
                      <th className="py-2.5 px-5 font-semibold">লিংক (URL)</th>
                      <th className="py-2.5 px-3 font-semibold">স্ট্যাটাস</th>
                      <th className="py-2.5 px-3 font-semibold">শেষ সফল</th>
                      <th className="py-2.5 px-5 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {webhooks.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 max-w-xs">
                          <p className="font-mono-num font-semibold text-[#172033] truncate">{w.url}</p>
                          <p className="text-[11px] text-slate-400 truncate">ইভেন্ট: {w.events.join(', ')}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span className={`w-1.5 h-1.5 rounded-full ${w.active ? 'bg-[#07865F]' : 'bg-red-500'}`} />
                            {w.active ? 'অ্যাক্টিভ' : 'বন্ধ'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[11px] font-mono-num text-slate-500">
                          {w.lastStatus ? `HTTP ${w.lastStatus}` : 'এখনো টেস্ট হয়নি'}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={testingId === w.id}
                              onClick={() => handleTestWebhook(w.id, w.url)}
                              className="px-2.5 py-1 border border-[#E5E7EB] hover:border-[#07865F] rounded text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" /> {testingId === w.id ? 'টেস্ট হচ্ছে...' : 'টেস্ট'}
                            </button>
                            <button
                              type="button"
                              onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'webhooks', w.id))}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: জেনে রাখুন FAQ Accordion */}
        <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172033]">জেনে রাখুন</h3>
          <div className="divide-y divide-[#E5E7EB]">
            {DEVELOPER_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#172033] hover:text-[#07865F]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && <p className="text-[11px] text-slate-600 leading-relaxed mt-2">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Create API Key Modal */}
      {keyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন API কী তৈরি করুন</h3>
              <button type="button" onClick={() => setKeyModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleGenerateKey} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">কী এর নাম *</label>
                <input
                  required
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  placeholder="যেমন: WooCommerce Store বা Own Website"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold">পারমিশন</p>
                {[
                  ['orders:write', 'অর্ডার তৈরি ও আপডেট'],
                  ['orders:read', 'অর্ডার লিস্ট দেখা'],
                  ['products:read', 'প্রোডাক্ট ও স্টক দেখা'],
                  ['products:write', 'স্টক আপডেট করা'],
                ].map(([perm, lbl]) => (
                  <label key={perm} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keyPermissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                      className="accent-[#07865F]"
                    />
                    <span>{lbl}</span>
                    <code className="text-[10px] text-slate-400 font-mono-num">({perm})</code>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setKeyModalOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  তৈরি করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Webhook Modal */}
      {whModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ওয়েবহুক যোগ করুন</h3>
              <button type="button" onClick={() => setWhModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddWebhook} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Webhook URL *</label>
                <input
                  required
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://yoursite.com/api/shopmanager-webhook"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Signing Secret (ঐচ্ছিক)</label>
                <input
                  value={whSecret}
                  onChange={(e) => setWhSecret(e.target.value)}
                  placeholder="whsec_..."
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold">কোন কোন ইভেন্ট পাঠাবেন</p>
                {[
                  ['order.created', 'নতুন অর্ডার তৈরি হলে'],
                  ['order.status_updated', 'অর্ডার স্ট্যাটাস পরিবর্তন হলে'],
                  ['parcel.booked', 'কুরিয়ার পার্সেল বুক হলে'],
                  ['parcel.delivered', 'পার্সেল ডেলিভারি হলে'],
                ].map(([ev, lbl]) => (
                  <label key={ev} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whEvents.includes(ev)}
                      onChange={() => toggleWebhookEvent(ev)}
                      className="accent-[#07865F]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWhModalOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  যোগ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* API Documentation Modal */}
      {docsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-2xl w-full p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#07865F]" /> REST API ও Webhook ডকুমেন্টেশন
              </h3>
              <button type="button" onClick={() => setDocsOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-bold text-[#172033] mb-1">১. অথেনটিকেশন হেডার</p>
                <pre className="p-3 bg-slate-900 text-emerald-300 rounded-lg font-mono-num overflow-x-auto">
                  {`Authorization: Bearer smbd_live_YOUR_API_KEY\nContent-Type: application/json`}
                </pre>
              </div>
              <div>
                <p className="font-bold text-[#172033] mb-1">২. নতুন অর্ডার পাঠান (POST /orders)</p>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono-num overflow-x-auto">
                  {`POST ${apiBaseUrl}/orders\n{\n  "customerName": "তানভীর আহমেদ",\n  "customerPhone": "+8801711000000",\n  "address": "বাড়ি ১২, রোড ৫, মিরপুর ১০, ঢাকা",\n  "district": "ঢাকা",\n  "items": [{ "sku": "TSHIRT-BLK", "quantity": 1, "unitPrice": 550 }],\n  "deliveryCharge": 60,\n  "paymentMethod": "cod"\n}`}
                </pre>
              </div>
              <div>
                <p className="font-bold text-[#172033] mb-1">৩. Webhook Signature যাচাই (HMAC-SHA256)</p>
                <p className="text-slate-600">
                  প্রতিটি Webhook রিকোয়েস্টের সাথে <code className="px-1 bg-slate-100 rounded">X-ShopManager-Signature</code> হেডার পাঠানো হয় যাতে আপনি নিশ্চিত হতে পারেন ডেটা নিরাপদ উৎস থেকে এসেছে।
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

type SettingsSection = 'hub' | 'stores' | 'features' | 'confirmation' | 'sms' | 'integrations';

const DEFAULT_SMS_EVENTS: Array<{ key: string; label: string; defaultOn: boolean; defaultTemplate: string }> = [
  { key: 'order_created', label: 'অর্ডার নেওয়া হলে', defaultOn: true, defaultTemplate: 'প্রিয় {customer}, {store} এ আপনার অর্ডার #{order} গ্রহণ করা হয়েছে। মোট বিল: {amount}৳।' },
  { key: 'order_confirmed', label: 'অর্ডার কনফার্ম হলে', defaultOn: true, defaultTemplate: 'আপনার অর্ডার #{order} কনফার্ম হয়েছে। শীঘ্রই কুরিয়ারে পাঠানো হবে। - {store}' },
  { key: 'parcel_booked', label: 'পার্সেল বুক হলে (ট্র্যাকিং লিংক)', defaultOn: true, defaultTemplate: 'আপনার পার্সেল {courier}-এ বুক হয়েছে। ট্র্যাকিং কোড: {tracking}।' },
  { key: 'courier_handover', label: 'কুরিয়ারে পাঠালে', defaultOn: false, defaultTemplate: 'আপনার অর্ডার #{order} কুরিয়ার পার্টনারের কাছে হস্তান্তর করা হয়েছে।' },
  { key: 'out_for_delivery', label: 'ডেলিভারিতে বের হলে', defaultOn: false, defaultTemplate: 'আপনার পার্সেল আজ ডেলিভারির জন্য বের হয়েছে। অনুগ্রহ করে ফোন চালু রাখুন।' },
  { key: 'order_delivered', label: 'ডেলিভারি হলে', defaultOn: true, defaultTemplate: 'অর্ডার #{order} ডেলিভারি সম্পন্ন হয়েছে। {store} থেকে কেনাকাটার জন্য ধন্যবাদ!' },
  { key: 'order_cancelled', label: 'অর্ডার ক্যানসেল হলে', defaultOn: false, defaultTemplate: 'আপনার অর্ডার #{order} বাতিল করা হয়েছে। সহায়তার জন্য কল করুন: {store_phone}' },
  { key: 'advance_received', label: 'অগ্রিম টাকা পেলে', defaultOn: false, defaultTemplate: 'আপনার অর্ডার #{order}-এর জন্য {amount}৳ অগ্রিম পেমেন্ট পাওয়া গেছে। ধন্যবাদ!' },
  { key: 'return_received', label: 'ফেরত মাল পেলে', defaultOn: false, defaultTemplate: 'অর্ডার #{order}-এর রিটার্ন পার্সেল আমরা বুঝে পেয়েছি।' },
  { key: 'incomplete_order', label: 'অর্ডার শেষ না করলে', defaultOn: false, defaultTemplate: 'আপনার কার্টে পণ্য রয়েছে! অর্ডারটি সম্পূর্ণ করতে আমাদের ওয়েবসাইট দেখুন। - {store}' },
];

const OWNER_SMS_ALERTS: Array<{ key: string; label: string; defaultTemplate: string }> = [
  { key: 'owner_parcel_stuck', label: 'পার্সেল আটকে গেলে', defaultTemplate: 'সতর্কতা: পার্সেল {tracking} ৩ দিনের বেশি সময় আটকে আছে।' },
  { key: 'owner_return_risk', label: 'ফেরত মাল হারাতে পারে', defaultTemplate: 'সতর্কতা: রিটার্ন পার্সেল {tracking} এখনো বুঝে নেওয়া হয়নি।' },
  { key: 'owner_low_stock', label: 'স্টক কমে গেলে', defaultTemplate: 'সতর্কতা: {product}-এর স্টক {qty}টিতে নেমে এসেছে।' },
];

// Reusable Toggle Switch component matching eComAlo UI
const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void; disabled?: boolean }> = ({
  checked,
  onChange,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
      checked ? 'bg-[#07865F]' : 'bg-slate-200'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-4' : 'translate-x-0.5'
      }`}
    />
  </button>
);

// 2. Settings Hub & Sub-Pages (matches images e074a72b, 7c24e81d, 453275fd, 6b1f0479, 96f0d24a, 56ee4d19)
export const SettingsPage: React.FC = () => {
  const { activeStore, stores, user, userProfile, switchStore, refreshStores } = useAuth();
  const { members, products } = useStoreData();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const sectionParam = (searchParams.get('section') as SettingsSection) || 'hub';
  const section: SettingsSection = ['hub', 'stores', 'features', 'confirmation', 'sms', 'integrations'].includes(
    sectionParam
  )
    ? sectionParam
    : 'hub';

  const openSection = (sec: SettingsSection) => {
    if (sec === 'hub') {
      setSearchParams({});
    } else {
      setSearchParams({ section: sec });
    }
  };

  // --- Stores & Store Settings section state ---
  const [storeSearch, setStoreSearch] = useState('');
  const [storeMenuId, setStoreMenuId] = useState<string | null>(null);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [storeViewMode, setStoreViewMode] = useState<'list' | 'settings' | 'domain'>('list');
  const [storeTab, setStoreTab] = useState<'info' | 'orders' | 'delivery' | 'messages'>('info');
  const [newStoreModal, setNewStoreModal] = useState(false);
  const [savingStore, setSavingStore] = useState(false);

  // Store Settings Form States (4 tabs + domain)
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPrefix, setEditPrefix] = useState('ORD');
  const [editNextOrderNum, setEditNextOrderNum] = useState('1');
  const [editCustomDomain, setEditCustomDomain] = useState('');
  const [editLogoUrl, setEditLogoUrl] = useState('');
  const [storeLogoUploading, setStoreLogoUploading] = useState(false);
  const storeLogoInputRef = useRef<HTMLInputElement>(null);
  const storeCameraInputRef = useRef<HTMLInputElement>(null);

  // Tab 2: অর্ডার
  const [packBeforeBook, setPackBeforeBook] = useState(true);
  const [requirePackingPhoto, setRequirePackingPhoto] = useState(false);
  const [minPackingPhotos, setMinPackingPhotos] = useState('1');
  const [requireProductScan, setRequireProductScan] = useState(false);
  const [returnLostDays, setReturnLostDays] = useState('7');
  const [requireDamagedPhoto, setRequireDamagedPhoto] = useState(false);
  const [autoClaimOvercharge, setAutoClaimOvercharge] = useState(true);
  const [claimChargeTolerance, setClaimChargeTolerance] = useState('5');
  const [claimFollowupDays, setClaimFollowupDays] = useState('3');
  const [claimAfterDeliveryDays, setClaimAfterDeliveryDays] = useState('10');

  // Tab 3: ডেলিভারি
  const [defaultParcelWeightKg, setDefaultParcelWeightKg] = useState('0.5');
  const [deliveryDaysInsideDhaka, setDeliveryDaysInsideDhaka] = useState('2');
  const [deliveryDaysSuburbs, setDeliveryDaysSuburbs] = useState('3');
  const [deliveryDaysOutsideDhaka, setDeliveryDaysOutsideDhaka] = useState('4');
  const [pickupSlaHours, setPickupSlaHours] = useState('24');
  const [stuckSlaHours, setStuckSlaHours] = useState('72');
  const [lostSlaDays, setLostSlaDays] = useState('15');
  const [riderFeePerDelivery, setRiderFeePerDelivery] = useState('0');
  const [riderMaxRetries, setRiderMaxRetries] = useState('3');

  // Tab 4: মেসেজ ও রিসিট
  const [posReceiptFooter, setPosReceiptFooter] = useState('');
  const [msgConfirmPrompt, setMsgConfirmPrompt] = useState(
    'আসসালামু আলাইকুম {নাম}, {দোকান} থেকে আপনার অর্ডার {অর্ডার নম্বর} পেয়েছি। মোট {টাকা}। অর্ডারটি কনফার্ম করতে এই মেসেজের উত্তরে "হ্যাঁ" লিখুন।'
  );
  const [msgShippedNotice, setMsgShippedNotice] = useState(
    '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} {কুরিয়ার} কুরিয়ারে পাঠানো হয়েছে। পার্সেল কোথায় আছে এখানে দেখুন: {ট্র্যাকিং লিংক} ধন্যবাদ, {দোকান}'
  );
  const [msgDeliveredThanks, setMsgDeliveredThanks] = useState(
    '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} পৌঁছে গেছে। {দোকান} থেকে কেনার জন্য ধন্যবাদ। কোনো সমস্যা হলে এই নম্বরে জানাবেন।'
  );
  const [msgDueReminder, setMsgDueReminder] = useState(
    '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} এর {বাকি টাকা} এখনো বাকি আছে। সুবিধামতো সময়ে দিয়ে দিন। ধন্যবাদ, {দোকান}'
  );
  const [activeMsgField, setActiveMsgField] = useState<
    'confirmPrompt' | 'shippedNotice' | 'deliveredThanks' | 'dueReminder'
  >('confirmPrompt');

  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreSlug, setNewStoreSlug] = useState('');
  const [newStorePhone, setNewStorePhone] = useState('');
  const [newStoreAddress, setNewStoreAddress] = useState('ঢাকা, বাংলাদেশ');
  const [newStoreLogoUrl, setNewStoreLogoUrl] = useState('');
  const newStoreLogoInputRef = useRef<HTMLInputElement>(null);

  // --- Confirmation Settings state ---
  const [assignmentMode, setAssignmentMode] = useState<'manual' | 'round_robin' | 'shared_list'>('manual');
  const [maxCalls, setMaxCalls] = useState('3');
  const [callInterval, setCallInterval] = useState('60');
  const [autoCancelNoAnswer, setAutoCancelNoAnswer] = useState(false);
  const [allowLowStockConfirm, setAllowLowStockConfirm] = useState(false);
  const [savingConfirm, setSavingConfirm] = useState(false);

  // --- SMS Settings state ---
  const [smsServiceEnabled, setSmsServiceEnabled] = useState(true);
  const [smsSettingsMap, setSmsSettingsMap] = useState<Record<string, boolean>>({});
  const [smsTemplatesMap, setSmsTemplatesMap] = useState<Record<string, string>>({});
  const [ownerAlertPhone, setOwnerAlertPhone] = useState('');
  const [editingTemplateKey, setEditingTemplateKey] = useState<{ key: string; label: string } | null>(null);
  const [templateDraft, setTemplateDraft] = useState('');
  const [smsHistoryOpen, setSmsHistoryOpen] = useState(false);
  const [smsLogs, setSmsLogs] = useState<SmsLogRecord[]>([]);

  // --- Website Connections state ---
  const [websites, setWebsites] = useState<ConnectedWebsiteRecord[]>([]);
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [sitePlatform, setSitePlatform] = useState<ConnectedWebsiteRecord['platform']>('woocommerce');

  useEffect(() => {
    if (!activeStore) return;
    setAssignmentMode(activeStore.orderAssignmentMode || 'manual');
    setMaxCalls(String(activeStore.maxCallAttempts ?? 3));
    setCallInterval(String(activeStore.callIntervalMinutes ?? 60));
    setAutoCancelNoAnswer(Boolean(activeStore.autoCancelNoAnswer));
    setAllowLowStockConfirm(Boolean(activeStore.allowConfirmLowStock));

    setSmsServiceEnabled(activeStore.smsEnabled ?? true);
    const defaultSms: Record<string, boolean> = {};
    DEFAULT_SMS_EVENTS.forEach((ev) => {
      defaultSms[ev.key] = activeStore.smsSettings?.[ev.key] ?? ev.defaultOn;
    });
    OWNER_SMS_ALERTS.forEach((ev) => {
      defaultSms[ev.key] = activeStore.smsSettings?.[ev.key] ?? false;
    });
    setSmsSettingsMap(defaultSms);
    setSmsTemplatesMap(activeStore.smsTemplates || {});
    setOwnerAlertPhone(activeStore.ownerAlertPhone || '');
  }, [activeStore]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const unsubSites = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'connected_websites'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => setWebsites(snap.docs.map((d) => d.data() as ConnectedWebsiteRecord))
    );
    const unsubSms = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'sms_logs'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setSmsLogs(snap.docs.map((d) => d.data() as SmsLogRecord))
    );
    return () => {
      unsubSites();
      unsubSms();
    };
  }, [activeStore?.id]);

  // --- Store Settings & Domain Helpers ---
  const populateStoreForm = (st: Store) => {
    setSelectedStore(st);
    setEditName(st.name || '');
    setEditPhone(st.phone || '');
    setEditSlug(st.slug || '');
    setEditEmail(st.email || '');
    setEditAddress(st.address || '');
    setEditPrefix(st.orderPrefix || 'ORD');
    setEditNextOrderNum(String(st.nextOrderNumber ?? 1));
    setEditCustomDomain(st.customDomain || '');
    setEditLogoUrl(st.logoUrl || '');

    setPackBeforeBook(st.packBeforeBook ?? true);
    setRequirePackingPhoto(st.requirePackingPhoto ?? false);
    setMinPackingPhotos(String(st.minPackingPhotos ?? 1));
    setRequireProductScan(st.requireProductScan ?? false);
    setReturnLostDays(String(st.returnLostDays ?? 7));
    setRequireDamagedPhoto(st.requireDamagedPhoto ?? false);
    setAutoClaimOvercharge(st.autoClaimOvercharge ?? true);
    setClaimChargeTolerance(String(st.claimChargeTolerance ?? 5));
    setClaimFollowupDays(String(st.claimFollowupDays ?? 3));
    setClaimAfterDeliveryDays(String(st.claimAfterDeliveryDays ?? 10));

    setDefaultParcelWeightKg(String(st.defaultParcelWeightKg ?? 0.5));
    setDeliveryDaysInsideDhaka(String(st.deliveryDaysInsideDhaka ?? 2));
    setDeliveryDaysSuburbs(String(st.deliveryDaysSuburbs ?? 3));
    setDeliveryDaysOutsideDhaka(String(st.deliveryDaysOutsideDhaka ?? 4));
    setPickupSlaHours(String(st.pickupSlaHours ?? 24));
    setStuckSlaHours(String(st.stuckSlaHours ?? 72));
    setLostSlaDays(String(st.lostSlaDays ?? 15));
    setRiderFeePerDelivery(String(st.riderFeePerDelivery ?? 0));
    setRiderMaxRetries(String(st.riderMaxRetries ?? 3));

    setPosReceiptFooter(st.posReceiptFooter || '');
    setMsgConfirmPrompt(
      st.customerMessageTemplates?.confirmPrompt ||
        'আসসালামু আলাইকুম {নাম}, {দোকান} থেকে আপনার অর্ডার {অর্ডার নম্বর} পেয়েছি। মোট {টাকা}। অর্ডারটি কনফার্ম করতে এই মেসেজের উত্তরে "হ্যাঁ" লিখুন।'
    );
    setMsgShippedNotice(
      st.customerMessageTemplates?.shippedNotice ||
        '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} {কুরিয়ার} কুরিয়ারে পাঠানো হয়েছে। পার্সেল কোথায় আছে এখানে দেখুন: {ট্র্যাকিং লিংক} ধন্যবাদ, {দোকান}'
    );
    setMsgDeliveredThanks(
      st.customerMessageTemplates?.deliveredThanks ||
        '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} পৌঁছে গেছে। {দোকান} থেকে কেনার জন্য ধন্যবাদ। কোনো সমস্যা হলে এই নম্বরে জানাবেন।'
    );
    setMsgDueReminder(
      st.customerMessageTemplates?.dueReminder ||
        '{নাম}, আপনার অর্ডার {অর্ডার নম্বর} এর {বাকি টাকা} এখনো বাকি আছে। সুবিধামতো সময়ে দিয়ে দিন। ধন্যবাদ, {দোকান}'
    );
  };

  const openStoreSettings = (st: Store, tab: 'info' | 'orders' | 'delivery' | 'messages' = 'info') => {
    populateStoreForm(st);
    setStoreTab(tab);
    setStoreViewMode('settings');
    setStoreMenuId(null);
  };

  const openStoreDomain = (st: Store) => {
    populateStoreForm(st);
    setStoreViewMode('domain');
    setStoreMenuId(null);
  };

  const handleVisitStorefront = async (st: Store) => {
    setStoreMenuId(null);
    const cleanSlug = (st.slug || '').trim().toLowerCase();
    if (!cleanSlug) {
      showToast('দোকানের লিংক (slug) পাওয়া যায়নি।', 'error');
      return;
    }
    try {
      if (st.id === activeStore?.id) {
        await syncAllPublicProducts(st, products, cleanSlug);
      } else {
        await syncPublicStoreDoc(st, { slug: cleanSlug });
      }
    } catch {
      // allow navigation even if background sync hits network delay
    }
    navigate(`/shop/${cleanSlug}`);
  };

  const handleStoreLogoFile = async (file?: File | null, target: 'edit' | 'new' = 'edit') => {
    if (!file) return;
    setStoreLogoUploading(true);
    try {
      const compressed = await compressImageFile(file, 640, 160000);
      if (target === 'new') {
        setNewStoreLogoUrl(compressed);
      } else {
        setEditLogoUrl(compressed);
      }
      showToast('দোকানের ছবি যুক্ত হয়েছে। সংরক্ষণ করতে "সেভ করুন" চাপুন।', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।', 'error');
    } finally {
      setStoreLogoUploading(false);
      if (storeLogoInputRef.current) storeLogoInputRef.current.value = '';
      if (storeCameraInputRef.current) storeCameraInputRef.current.value = '';
      if (newStoreLogoInputRef.current) newStoreLogoInputRef.current.value = '';
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    const cleanSlug = createStoreSlug(editSlug.trim() || trimmedName);
    const cleanPrefix = (editPrefix.trim().replace(/[^A-Za-z0-9]/g, '') || 'ORD').toUpperCase();
    const minNextOrder = Math.max(selectedStore.nextOrderNumber || 1, Number(editNextOrderNum) || 1);

    if (!trimmedName || trimmedPhone.length < 6) {
      showToast('দোকানের নাম এবং সঠিক মোবাইল নম্বর দিন।', 'error');
      return;
    }

    setSavingStore(true);
    try {
      const trimmedLogo = editLogoUrl.trim();
      const updates: Record<string, unknown> = {
        name: trimmedName,
        phone: trimmedPhone,
        slug: cleanSlug,
        logoUrl: trimmedLogo,
        email: editEmail.trim(),
        address: editAddress.trim(),
        orderPrefix: cleanPrefix,
        nextOrderNumber: minNextOrder,
        packBeforeBook,
        requirePackingPhoto,
        minPackingPhotos: Math.min(10, Math.max(1, Number(minPackingPhotos) || 1)),
        requireProductScan,
        returnLostDays: Math.min(90, Math.max(1, Number(returnLostDays) || 7)),
        requireDamagedPhoto,
        autoClaimOvercharge,
        claimChargeTolerance: Math.max(0, Number(claimChargeTolerance) || 0),
        claimFollowupDays: Math.min(60, Math.max(1, Number(claimFollowupDays) || 3)),
        claimAfterDeliveryDays: Math.min(90, Math.max(1, Number(claimAfterDeliveryDays) || 10)),
        defaultParcelWeightKg: Math.max(0.1, Number(defaultParcelWeightKg) || 0.5),
        deliveryDaysInsideDhaka: Math.min(30, Math.max(1, Number(deliveryDaysInsideDhaka) || 2)),
        deliveryDaysSuburbs: Math.min(30, Math.max(1, Number(deliveryDaysSuburbs) || 3)),
        deliveryDaysOutsideDhaka: Math.min(30, Math.max(1, Number(deliveryDaysOutsideDhaka) || 4)),
        pickupSlaHours: Math.min(240, Math.max(1, Number(pickupSlaHours) || 24)),
        stuckSlaHours: Math.min(500, Math.max(1, Number(stuckSlaHours) || 72)),
        lostSlaDays: Math.min(90, Math.max(1, Number(lostSlaDays) || 15)),
        riderFeePerDelivery: Math.max(0, Number(riderFeePerDelivery) || 0),
        riderMaxRetries: Math.min(15, Math.max(1, Number(riderMaxRetries) || 3)),
        posReceiptFooter: posReceiptFooter.trim(),
        customerMessageTemplates: {
          confirmPrompt: msgConfirmPrompt.trim(),
          shippedNotice: msgShippedNotice.trim(),
          deliveredThanks: msgDeliveredThanks.trim(),
          dueReminder: msgDueReminder.trim(),
        },
        updatedAt: serverTimestamp(),
      };

      await updateDoc(doc(db, 'stores', selectedStore.id), updates);

      await syncPublicStoreDoc(
        { ...selectedStore, ...(updates as unknown as Partial<Store>), slug: cleanSlug, logoUrl: trimmedLogo },
        { name: trimmedName, phone: trimmedPhone, slug: cleanSlug, logoUrl: trimmedLogo },
        selectedStore.slug !== cleanSlug ? selectedStore.slug : undefined
      );
      if (selectedStore.id === activeStore?.id && products.length > 0) {
        await syncAllPublicProducts(
          { ...selectedStore, ...(updates as unknown as Partial<Store>), slug: cleanSlug, logoUrl: trimmedLogo },
          products,
          cleanSlug
        );
      }

      await refreshStores();
      setSelectedStore({ ...selectedStore, ...(updates as unknown as Partial<Store>), slug: cleanSlug });
      showToast('দোকানের তথ্য সফলভাবে সেভ হয়েছে!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'দোকানের তথ্য আপডেট করা যায়নি';
      showToast(`সেভ ব্যর্থ হয়েছে: ${msg}`, 'error');
    } finally {
      setSavingStore(false);
    }
  };

  const handleSaveCustomDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    const cleaned = editCustomDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
    if (!cleaned || !cleaned.includes('.')) {
      showToast('সঠিক ডোমেইন নাম লিখুন (যেমন: myshop.com)', 'error');
      return;
    }
    setSavingStore(true);
    try {
      await updateDoc(doc(db, 'stores', selectedStore.id), {
        customDomain: cleaned,
        updatedAt: serverTimestamp(),
      });
      await syncPublicStoreDoc(selectedStore, { customDomain: cleaned });
      await refreshStores();
      setSelectedStore({ ...selectedStore, customDomain: cleaned });
      setEditCustomDomain(cleaned);
      showToast(`${cleaned} ডোমেইন যুক্ত হয়েছে! এখন DNS রেকর্ড বসান।`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ডোমেইন সেভ করা যায়নি';
      showToast(msg, 'error');
    } finally {
      setSavingStore(false);
    }
  };

  const insertMessageVariable = (token: string) => {
    if (activeMsgField === 'confirmPrompt') setMsgConfirmPrompt((prev) => `${prev} ${token}`.trim());
    else if (activeMsgField === 'shippedNotice') setMsgShippedNotice((prev) => `${prev} ${token}`.trim());
    else if (activeMsgField === 'deliveredThanks') setMsgDeliveredThanks((prev) => `${prev} ${token}`.trim());
    else setMsgDueReminder((prev) => `${prev} ${token}`.trim());
  };

  const handleCreateNewStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newStoreName.trim() || !newStorePhone.trim()) return;
    setSavingStore(true);
    try {
      const storeId = createSafeId('store');
      const slug = createStoreSlug(newStoreSlug.trim() || newStoreName.trim());
      const normalizedPhone = normalizeBDPhone(newStorePhone);
      await setDoc(doc(db, 'stores', storeId), {
        id: storeId,
        ownerUid: user.uid,
        name: newStoreName.trim(),
        slug,
        phone: normalizedPhone,
        email: user.email || '',
        address: newStoreAddress.trim() || 'ঢাকা, বাংলাদেশ',
        orderPrefix: 'ORD',
        nextOrderNumber: 1,
        plan: activeStore?.plan || 'free_trial',
        subscriptionStatus: activeStore?.subscriptionStatus || 'trial',
        deliveryInsideDhaka: 60,
        deliverySuburbs: 100,
        deliveryOutsideDhaka: 120,
        storefrontEnabled: true,
        storefrontTheme: '#07865F',
        storefrontTagline: `${newStoreName.trim()} — বিশ্বস্ত অনলাইন শপ`,
        ...(newStoreLogoUrl ? { logoUrl: newStoreLogoUrl } : {}),
        smsCredits: 50,
        callCredits: 25,
        aiCredits: 20000,
        walletBalance: 0,
        posEnabled: true,
        darazEnabled: true,
        deliveryManEnabled: true,
        panelCallEnabled: true,
        autoCallEnabled: true,
        smsEnabled: true,
        aiAssistantEnabled: true,
        storeStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'stores', storeId, 'members', user.uid), {
        id: user.uid,
        uid: user.uid,
        storeId,
        name: userProfile?.name || user.displayName || 'মালিক',
        email: user.email || '',
        phone: normalizedPhone,
        role: 'owner',
        salary: 0,
        status: 'active',
        attendanceToday: 'present',
        canViewFinancials: true,
        canManageOrders: true,
        canManageInventory: true,
        canManageCourier: true,
        canManageTeam: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'public_stores', slug), {
        storeId,
        slug,
        name: newStoreName.trim(),
        ownerUid: user.uid,
        phone: normalizedPhone,
        logoUrl: newStoreLogoUrl || '',
        tagline: `${newStoreName.trim()} — বিশ্বস্ত অনলাইন শপ`,
        themeColor: '#07865F',
        deliveryInsideDhaka: 60,
        deliverySuburbs: 100,
        deliveryOutsideDhaka: 120,
        storefrontEnabled: true,
        updatedAt: serverTimestamp(),
      });
      await refreshStores();
      setNewStoreModal(false);
      setNewStoreName('');
      setNewStoreSlug('');
      setNewStorePhone('');
      setNewStoreLogoUrl('');
      showToast('নতুন দোকান সফলভাবে যোগ হয়েছে!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'stores');
    } finally {
      setSavingStore(false);
    }
  };

  const handleToggleFeature = async (field: keyof Store, value: boolean, label: string) => {
    if (!activeStore) return;
    await updateDoc(doc(db, 'stores', activeStore.id), {
      [field]: value,
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
    showToast(`${label} ${value ? 'চালু করা হয়েছে' : 'বন্ধ করা হয়েছে'}।`, 'info');
  };

  const handleSaveConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    setSavingConfirm(true);
    try {
      await updateDoc(doc(db, 'stores', activeStore.id), {
        orderAssignmentMode: assignmentMode,
        maxCallAttempts: Math.min(20, Math.max(1, Number(maxCalls) || 3)),
        callIntervalMinutes: Math.min(1440, Math.max(1, Number(callInterval) || 60)),
        autoCancelNoAnswer,
        allowConfirmLowStock: allowLowStockConfirm,
        updatedAt: serverTimestamp(),
      });
      await refreshStores();
      showToast('কনফার্মেশন সেটিংস সেভ হয়েছে!', 'success');
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleToggleSmsEvent = async (key: string, nextVal: boolean) => {
    if (!activeStore) return;
    const updated = { ...smsSettingsMap, [key]: nextVal };
    setSmsSettingsMap(updated);
    await updateDoc(doc(db, 'stores', activeStore.id), {
      smsSettings: updated,
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
  };

  const handleToggleSmsService = async () => {
    if (!activeStore) return;
    const next = !smsServiceEnabled;
    setSmsServiceEnabled(next);
    await updateDoc(doc(db, 'stores', activeStore.id), {
      smsEnabled: next,
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
    showToast(next ? 'এসএমএস সেবা চালু হয়েছে।' : 'এসএমএস সেবা ইনঅ্যাক্টিভ করা হয়েছে।', 'info');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !editingTemplateKey) return;
    const nextTemplates = { ...smsTemplatesMap, [editingTemplateKey.key]: templateDraft.trim() };
    setSmsTemplatesMap(nextTemplates);
    await updateDoc(doc(db, 'stores', activeStore.id), {
      smsTemplates: nextTemplates,
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
    setEditingTemplateKey(null);
    showToast('এসএমএস টেমপ্লেট সেভ হয়েছে!', 'success');
  };

  const handleSaveOwnerPhone = async () => {
    if (!activeStore) return;
    await updateDoc(doc(db, 'stores', activeStore.id), {
      ownerAlertPhone: ownerAlertPhone.trim(),
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
    showToast('সতর্কতা নম্বর সংরক্ষণ করা হয়েছে।', 'success');
  };

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !siteName.trim() || !siteUrl.trim()) return;
    const id = createSafeId('web');
    await setDoc(doc(db, 'stores', activeStore.id, 'connected_websites', id), {
      id,
      storeId: activeStore.id,
      name: siteName.trim(),
      url: siteUrl.trim(),
      platform: sitePlatform,
      webhookSecret: `site_${Math.random().toString(36).slice(2, 10)}`,
      active: true,
      lastOrderAt: 'এখনো অর্ডার আসেনি',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSiteName('');
    setSiteUrl('');
    setSiteModalOpen(false);
    showToast('ওয়েবসাইট সফলভাবে যুক্ত হয়েছে!', 'success');
  };

  // --- HUB VIEW (image_e074a72b.png) ---
  if (section === 'hub') {
    const HUB_CARDS = [
      {
        title: 'দোকানসমূহ',
        desc: 'দোকানের তথ্য আর নিয়ম',
        icon: StoreIcon,
        onClick: () => openSection('stores'),
      },
      {
        title: 'ফিচার',
        desc: 'কোন কোন ফিচার ব্যবহার করবেন',
        icon: Tag,
        onClick: () => openSection('features'),
      },
      {
        title: 'স্টাফ',
        desc: 'আপনার টিম আর তাদের দোকান',
        icon: Users,
        onClick: () => navigate('/dashboard/team'),
      },
      {
        title: 'কুরিয়ার সেটিংস',
        desc: 'কুরিয়ার অ্যাকাউন্ট আর বুকিং',
        icon: Truck,
        onClick: () => navigate('/dashboard/courier-settings'),
      },
      {
        title: 'কনফার্মেশন সেটিংস',
        desc: 'অর্ডার কনফার্ম করার নিয়ম',
        icon: Phone,
        onClick: () => openSection('confirmation'),
      },
      {
        title: 'অটো কল সেটিংস',
        desc: 'অটো কলের সময় আর নিয়ম',
        icon: PhoneCall,
        onClick: () => navigate('/dashboard/orders/auto-call'),
      },
      {
        title: 'এসএমএস সেটিংস',
        desc: 'কাস্টমার কোন এসএমএস পাবে',
        icon: MessageSquare,
        onClick: () => openSection('sms'),
      },
      {
        title: 'ওয়েবসাইট সংযোগ',
        desc: 'নিজের ওয়েবসাইট থেকে অর্ডার আনা',
        icon: Plug,
        onClick: () => openSection('integrations'),
      },
      {
        title: 'ডেভেলপার',
        desc: 'API কী আর ওয়েবহুক, ডেভেলপারের কাজ',
        icon: KeyRound,
        onClick: () => navigate('/dashboard/developer'),
      },
    ];

    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {HUB_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="bg-white border border-[#E5E7EB] hover:border-[#07865F]/50 hover:shadow-sm rounded-xl p-5 text-left transition-all group"
            >
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center mb-3.5">
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#172033] inline-flex items-center gap-1">
                <span>{card.title}</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </p>
              <p className="text-xs text-slate-500 mt-1">{card.desc}</p>
            </button>
          );
        })}
      </div>
    );
  }

  // --- STORES SECTION (images 006b3223, 42f11998, 27c4cdb2, 6e35e790, 2eb4e098, 039bde76, 53faf806) ---
  if (section === 'stores') {
    const filteredStores = stores.filter(
      (s) =>
        s.name.toLowerCase().includes(storeSearch.toLowerCase()) ||
        s.slug.toLowerCase().includes(storeSearch.toLowerCase()) ||
        s.phone.includes(storeSearch)
    );

    // Sub-View 1: Custom Domain (image_53faf806.png)
    if (storeViewMode === 'domain' && selectedStore) {
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 flex items-center gap-1.5">
              <span>এখন দোকানের লিংক</span>
              <button
                type="button"
                onClick={() => handleVisitStorefront(selectedStore)}
                className="inline-flex items-center gap-1 font-semibold text-[#07865F] hover:underline font-mono-num"
              >
                {selectedStore.slug}.shopmanagerbd.com <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setStoreViewMode('settings')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold text-[#172033] hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {selectedStore.name}
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-6">
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-3">
                <h3 className="text-xs font-bold text-[#172033]">নিজের ডোমেইনে দোকান খুলুন</h3>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  ডোমেইন যুক্ত করলে কাস্টমার myshop.com লিখেই আপনার দোকানে ঢুকতে পারবে
                </p>
              </div>

              <div className="lg:col-span-5">
                <form onSubmit={handleSaveCustomDomain} className="space-y-2">
                  <label className="block text-xs font-bold text-[#172033]">ডোমেইন</label>
                  <div className="flex items-center gap-2">
                    <input
                      value={editCustomDomain}
                      onChange={(e) => setEditCustomDomain(e.target.value)}
                      placeholder="myshop.com"
                      className="flex-1 px-3 py-2 border-2 border-[#07865F] rounded-lg text-xs font-mono-num focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingStore}
                      className="px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg whitespace-nowrap disabled:opacity-60"
                    >
                      {savingStore ? 'যুক্ত হচ্ছে...' : 'শুরু করুন'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    www লিখতে হবে না, আমরা নিজেরাই ঠিক করে নেব
                  </p>
                </form>

                {selectedStore.customDomain && (
                  <div className="mt-4 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#07865F]">যুক্ত ডোমেইন: {selectedStore.customDomain}</span>
                      <span className="px-2 py-0.5 rounded bg-white text-[#07865F] font-semibold text-[10px]">
                        DNS পেন্ডিং
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      আপনার ডোমেইন প্রোভাইডার (Namecheap / Cloudflare / GoDaddy) প্যানেলে নিচের CNAME রেকর্ডটি বসান:
                    </p>
                    <div className="bg-white border border-emerald-200 rounded-lg p-2.5 font-mono-num text-[11px] flex justify-between">
                      <span>Type: CNAME · Host: @ / www</span>
                      <span className="font-bold text-[#172033]">shops.shopmanagerbd.com</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 space-y-3">
                <h4 className="text-xs font-bold text-[#172033]">কীভাবে হবে</h4>
                {[
                  'ডোমেইনের নাম লিখুন',
                  'যেখান থেকে কিনেছেন, সেখানে রেকর্ড বসান',
                  'বাকিটা আমরা করি: DNS চেক, SSL, দোকান চালু',
                ].map((step, idx) => (
                  <div key={step} className="flex items-center gap-2.5 text-xs text-slate-600">
                    <span className="w-5 h-5 rounded-full bg-emerald-50 text-[#07865F] font-bold text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Sub-View 2: 4-Tab Store Settings Console (images 27c4cdb2, 6e35e790, 2eb4e098, 039bde76)
    if (storeViewMode === 'settings' && selectedStore) {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {editLogoUrl ? (
                <img
                  src={editLogoUrl}
                  alt={selectedStore.name}
                  className="w-9 h-9 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
                />
              ) : (
                <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#07865F] font-bold text-sm flex items-center justify-center uppercase shrink-0">
                  {selectedStore.name.charAt(0)}
                </span>
              )}
              <h2 className="text-base font-bold text-[#172033]">{selectedStore.name}</h2>
            </div>
            <button
              type="button"
              onClick={() => setStoreViewMode('list')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold text-[#172033] hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> দোকানসমূহ
            </button>
          </div>

          <form onSubmit={handleSaveStoreSettings} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            {/* 4 Sub-tabs */}
            <div className="px-6 pt-3 border-b border-[#E5E7EB] flex flex-wrap gap-6 text-xs">
              {(
                [
                  ['info', 'দোকানের তথ্য'],
                  ['orders', 'অর্ডার'],
                  ['delivery', 'ডেলিভারি'],
                  ['messages', 'মেসেজ ও রিসিট'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStoreTab(k)}
                  className={`pb-3 font-semibold border-b-2 transition-colors ${
                    storeTab === k
                      ? 'border-[#07865F] text-[#172033]'
                      : 'border-transparent text-slate-500 hover:text-[#172033]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* TAB 1: দোকানের তথ্য (image_27c4cdb2.png) */}
            {storeTab === 'info' && (
              <div className="divide-y divide-[#E5E7EB] text-xs">
                {/* Store Photo / Logo Row */}
                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">দোকানের ছবি / লোগো</h3>
                    <p className="text-[11px] text-slate-500 mt-1">
                      পিসি বা ফোনের গ্যালারি থেকে দোকানের ছবি দিন — অনলাইন দোকান ও প্যানেলে দেখা যাবে
                    </p>
                  </div>
                  <div className="lg:col-span-9">
                    <input
                      ref={storeLogoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleStoreLogoFile(e.target.files?.[0], 'edit')}
                      className="hidden"
                    />
                    <input
                      ref={storeCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleStoreLogoFile(e.target.files?.[0], 'edit')}
                      className="hidden"
                    />
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleStoreLogoFile(e.dataTransfer.files?.[0], 'edit');
                      }}
                      className="p-4 border border-dashed border-[#D1D5DB] hover:border-[#07865F] rounded-xl bg-slate-50/60 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors"
                    >
                      <div className="w-20 h-20 rounded-xl border border-[#E5E7EB] bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                        {storeLogoUploading ? (
                          <Loader2 className="w-6 h-6 animate-spin text-[#07865F]" />
                        ) : editLogoUrl ? (
                          <img src={editLogoUrl} alt={editName || 'দোকানের ছবি'} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-7 h-7 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {editLogoUrl ? 'দোকানের ছবি সংযুক্ত আছে' : 'দোকানের ছবি যোগ করুন (JPG, PNG, WEBP)'}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            সরাসরি পিসি বা ফোন গ্যালারি থেকে সিলেক্ট করুন অথবা এখানে ড্র্যাগ করে ছেড়ে দিন
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={storeLogoUploading}
                            onClick={() => storeLogoInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white rounded-lg text-xs font-semibold shadow-xs"
                          >
                            <Upload className="w-3.5 h-3.5" /> {editLogoUrl ? 'ছবি পরিবর্তন করুন' : 'গ্যালারি / পিসি থেকে নিন'}
                          </button>
                          <button
                            type="button"
                            disabled={storeLogoUploading}
                            onClick={() => storeCameraInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] text-[#172033] rounded-lg text-xs font-semibold"
                          >
                            <Camera className="w-3.5 h-3.5 text-[#07865F]" /> ছবি তুলুন
                          </button>
                          {editLogoUrl && (
                            <button
                              type="button"
                              onClick={() => setEditLogoUrl('')}
                              className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-red-200 hover:bg-red-50 text-red-600 rounded-lg text-xs font-semibold"
                            >
                              <X className="w-3.5 h-3.5" /> মুছুন
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">দোকানের তথ্য</h3>
                    <p className="text-[11px] text-slate-500 mt-1">দোকানের নাম আর প্রয়োজনীয় তথ্য লিখুন</p>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">দোকানের নাম *</label>
                      <input
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">মোবাইল নম্বর *</label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          required
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full pl-8 pr-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">দোকানের লিংক *</label>
                      <div className="flex">
                        <input
                          required
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500 font-mono-num">
                          .shopmanagerbd.com
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">কাস্টমার এই ঠিকানায় আপনার অনলাইন দোকান দেখবে</p>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">নিজের ডোমেইন</label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={selectedStore.customDomain || ''}
                          placeholder="এখনো কোনো ডোমেইন যুক্ত হয়নি"
                          className="flex-1 px-3 py-2 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg text-slate-500 font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => openStoreDomain(selectedStore)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg font-semibold text-[#172033] whitespace-nowrap"
                        >
                          <Link2 className="w-3.5 h-3.5 text-slate-500" /> নিজের ডোমেইন যুক্ত করুন
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">দোকানের লিংক হবে myshop.com এর মতো</p>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">যোগাযোগ ও ঠিকানা</h3>
                    <p className="text-[11px] text-slate-500 mt-1">এগুলো না দিলেও চলবে</p>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">ইমেইল</label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">ঠিকানা</label>
                      <textarea
                        rows={3}
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">অর্ডার নম্বর</h3>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">অর্ডার নম্বরের শুরু *</label>
                      <input
                        required
                        value={editPrefix}
                        onChange={(e) => setEditPrefix(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num uppercase focus:outline-none focus:border-[#07865F]"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        যেমন ORD দিলে অর্ডার নম্বর হবে #{editPrefix || 'ORD'}-10482
                      </p>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">পরের অর্ডার নম্বর</label>
                      <input
                        type="number"
                        min={selectedStore.nextOrderNumber || 1}
                        value={editNextOrderNum}
                        onChange={(e) => setEditNextOrderNum(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        পরের অর্ডার হবে #{editPrefix || 'ORD'}-{editNextOrderNum || 1}। প্রতিটা দোকানের গোনা আলাদা, শুধু বাড়ানো যায়
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: অর্ডার (image_6e35e790.png) */}
            {storeTab === 'orders' && (
              <div className="divide-y divide-[#E5E7EB] text-xs">
                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">অর্ডার</h3>
                  </div>
                  <div className="lg:col-span-9 space-y-4">
                    <div className="flex items-center gap-3">
                      <ToggleSwitch checked={packBeforeBook} onChange={setPackBeforeBook} />
                      <span className="font-semibold text-[#172033]">বুক করার আগে প্যাক করা লাগবে</span>
                    </div>
                    <div>
                      <p className="font-semibold text-[#172033] mb-1.5">ডেলিভারি চার্জ</p>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/online-shop?tab=checkout')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold text-[#172033] hover:border-[#07865F]"
                      >
                        চেকআউট সেটিংসে ঠিক করুন →
                      </button>
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        এলাকা অনুযায়ী চার্জ এক জায়গা থেকেই ঠিক হয়। দোকান আর প্যানেলের অর্ডার দুটোতেই এটা চলে
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">প্যাকিং</h3>
                  </div>
                  <div className="lg:col-span-9 space-y-4 max-w-xl">
                    <div className="flex items-center gap-3">
                      <ToggleSwitch checked={requirePackingPhoto} onChange={setRequirePackingPhoto} />
                      <span className="font-semibold text-[#172033]">প্যাকিংয়ের ছবি লাগবেই</span>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">কমপক্ষে কয়টি ছবি</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={minPackingPhotos}
                        onChange={(e) => setMinPackingPhotos(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <ToggleSwitch checked={requireProductScan} onChange={setRequireProductScan} />
                      <span className="font-semibold text-[#172033]">প্রতিটি প্রোডাক্ট স্ক্যান করতেই হবে</span>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">ফেরত</h3>
                  </div>
                  <div className="lg:col-span-9 space-y-4 max-w-xl">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">কত দিনে ফেরত না এলে হারাতে পারে ধরবে</label>
                      <div className="flex">
                        <input
                          type="number"
                          min={1}
                          value={returnLostDays}
                          onChange={(e) => setReturnLostDays(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          দিন
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <ToggleSwitch checked={requireDamagedPhoto} onChange={setRequireDamagedPhoto} />
                      <span className="font-semibold text-[#172033]">নষ্ট প্রোডাক্টের ছবি লাগবেই</span>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">কুরিয়ারের কাছে দাবি</h3>
                  </div>
                  <div className="lg:col-span-9 space-y-4">
                    <div className="flex items-center gap-3">
                      <ToggleSwitch checked={autoClaimOvercharge} onChange={setAutoClaimOvercharge} />
                      <span className="font-semibold text-[#172033]">বেশি চার্জ কাটলে নিজে থেকে দাবি খুলুন</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">কত টাকা পর্যন্ত বেশি চার্জ ছেড়ে দেবেন</label>
                        <div className="flex">
                          <span className="px-3 py-2 bg-[#F8FAFC] border border-r-0 border-[#E5E7EB] rounded-l-lg text-slate-500">
                            ৳
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={claimChargeTolerance}
                            onChange={(e) => setClaimChargeTolerance(e.target.value)}
                            className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-r-lg font-mono-num"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">কয়েক টাকার রাউন্ডিং-এ দাবি খোলার দরকার নেই</p>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">কুরিয়ারকে জানানোর কত দিন পরে আবার খোঁজ নেবেন</label>
                        <div className="flex">
                          <input
                            type="number"
                            min={1}
                            value={claimFollowupDays}
                            onChange={(e) => setClaimFollowupDays(e.target.value)}
                            className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                          />
                          <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                            দিন
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">ডেলিভারির কত দিন পরেও টাকা না এলে দাবি খুলবে</label>
                        <div className="flex">
                          <input
                            type="number"
                            min={1}
                            value={claimAfterDeliveryDays}
                            onChange={(e) => setClaimAfterDeliveryDays(e.target.value)}
                            className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                          />
                          <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                            দিন
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: ডেলিভারি (image_2eb4e098.png) */}
            {storeTab === 'delivery' && (
              <div className="divide-y divide-[#E5E7EB] text-xs">
                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">কুরিয়ার</h3>
                  </div>
                  <div className="lg:col-span-9 max-w-xl">
                    <label className="block font-semibold text-[#172033] mb-1.5">ডিফল্ট পার্সেল ওজন</label>
                    <div className="flex">
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        value={defaultParcelWeightKg}
                        onChange={(e) => setDefaultParcelWeightKg(e.target.value)}
                        className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                      />
                      <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                        কেজি
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">ডেলিভারির সময়</h3>
                    <p className="text-[11px] text-slate-500 mt-1">এর বেশি সময় লাগলে পার্সেলটি দেরির লিস্টে উঠবে</p>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">ঢাকা সিটিতে ডেলিভারির সময় *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={deliveryDaysInsideDhaka}
                          onChange={(e) => setDeliveryDaysInsideDhaka(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          দিন
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">ঢাকার আশেপাশে ডেলিভারির সময় *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={deliveryDaysSuburbs}
                          onChange={(e) => setDeliveryDaysSuburbs(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          দিন
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">ঢাকার বাইরে ডেলিভারির সময় *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={deliveryDaysOutsideDhaka}
                          onChange={(e) => setDeliveryDaysOutsideDhaka(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          দিন
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">আটকে থাকা ও হারানো পার্সেল</h3>
                    <p className="text-[11px] text-slate-500 mt-1">কুরিয়ার এত সময় কোনো খবর না দিলে আপনাকে জানানো হবে</p>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">বুকের পর পিকআপের সময় *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={pickupSlaHours}
                          onChange={(e) => setPickupSlaHours(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          ঘণ্টা
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">কত সময় আপডেট না এলে আটকে আছে ধরবে *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={stuckSlaHours}
                          onChange={(e) => setStuckSlaHours(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          ঘণ্টা
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">কত দিন আপডেট না এলে হারাতে পারে ধরবে *</label>
                      <div className="flex">
                        <input
                          required
                          type="number"
                          min={1}
                          value={lostSlaDays}
                          onChange={(e) => setLostSlaDays(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num"
                        />
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-500">
                          দিন
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">নিজের রাইডার</h3>
                  </div>
                  <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">প্রতি ডেলিভারিতে রাইডারের টাকা</label>
                      <div className="flex">
                        <span className="px-3 py-2 bg-[#F8FAFC] border border-r-0 border-[#E5E7EB] rounded-l-lg text-slate-500">
                          ৳
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={riderFeePerDelivery}
                          onChange={(e) => setRiderFeePerDelivery(e.target.value)}
                          className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-r-lg font-mono-num"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#172033] mb-1.5">কতবার চেষ্টার পর ফেরত</label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={riderMaxRetries}
                        onChange={(e) => setRiderMaxRetries(e.target.value)}
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: মেসেজ ও রিসিট (image_039bde76.png) */}
            {storeTab === 'messages' && (
              <div className="divide-y divide-[#E5E7EB] text-xs">
                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">দোকানে বিক্রি (POS)</h3>
                  </div>
                  <div className="lg:col-span-9 max-w-xl">
                    <label className="block font-semibold text-[#172033] mb-1.5">রিসিট এর নিচের লেখা</label>
                    <input
                      value={posReceiptFooter}
                      onChange={(e) => setPosReceiptFooter(e.target.value)}
                      placeholder="আমাদের দোকানে কেনার জন্য ধন্যবাদ"
                      className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                    />
                  </div>
                </div>

                <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-3">
                    <h3 className="font-bold text-[#172033]">কাস্টমারকে মেসেজ</h3>
                  </div>
                  <div className="lg:col-span-9 space-y-4">
                    <div>
                      <p className="text-[11px] text-slate-500 mb-2">লেখায় বসাতে চাপুন:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          '{নাম}',
                          '{অর্ডার নম্বর}',
                          '{টাকা}',
                          '{বাকি টাকা}',
                          '{কুরিয়ার}',
                          '{ট্র্যাকিং লিংক}',
                          '{দোকান}',
                        ].map((token) => (
                          <button
                            key={token}
                            type="button"
                            onClick={() => insertMessageVariable(token)}
                            className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[#07865F] font-semibold hover:bg-emerald-100"
                          >
                            {token}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">অর্ডার কনফার্ম করতে বলুন</label>
                        <textarea
                          rows={3}
                          value={msgConfirmPrompt}
                          onFocus={() => setActiveMsgField('confirmPrompt')}
                          onChange={(e) => setMsgConfirmPrompt(e.target.value)}
                          className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">কুরিয়ারে পাঠানোর খবর</label>
                        <textarea
                          rows={3}
                          value={msgShippedNotice}
                          onFocus={() => setActiveMsgField('shippedNotice')}
                          onChange={(e) => setMsgShippedNotice(e.target.value)}
                          className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">ডেলিভারির পর ধন্যবাদ</label>
                        <textarea
                          rows={3}
                          value={msgDeliveredThanks}
                          onFocus={() => setActiveMsgField('deliveredThanks')}
                          onChange={(e) => setMsgDeliveredThanks(e.target.value)}
                          className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#172033] mb-1.5">বাকি টাকার কথা মনে করান</label>
                        <textarea
                          rows={3}
                          value={msgDueReminder}
                          onFocus={() => setActiveMsgField('dueReminder')}
                          onChange={(e) => setMsgDueReminder(e.target.value)}
                          className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="px-6 py-4 bg-[#F8FAFC]/60 border-t border-[#E5E7EB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStoreViewMode('list')}
                className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                ক্যানসেল
              </button>
              <button
                type="submit"
                disabled={savingStore}
                className="px-5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {savingStore ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </form>
        </div>
      );
    }

    // Sub-View 3: Stores List Table + 3-dot Menu (images 006b3223 & 42f11998)
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => openSection('hub')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> সেটিংসে ফিরে যান
        </button>

        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-visible">
          <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="দোকানের নাম বা লিংক দিয়ে খুঁজুন"
                className="w-full pl-8 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#07865F]"
              />
            </div>
            <button
              type="button"
              onClick={() => setNewStoreModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
            >
              <Plus className="w-4 h-4" /> নতুন দোকান
            </button>
          </div>

          <div className="overflow-x-visible">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">দোকানের নাম</th>
                  <th className="py-3 px-4 font-semibold">মোবাইল নম্বর</th>
                  <th className="py-3 px-4 font-semibold">স্টাফ</th>
                  <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                  <th className="py-3 px-4 font-semibold text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredStores.map((st, idx) => {
                  const isMain = idx === 0;
                  const staffCount = st.id === activeStore?.id ? Math.max(0, members.length - 1) : 0;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => openStoreSettings(st)}
                          className="flex items-center gap-3 text-left group"
                        >
                          {st.logoUrl ? (
                            <img
                              src={st.logoUrl}
                              alt={st.name}
                              className="w-9 h-9 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#07865F] font-bold text-sm flex items-center justify-center uppercase shrink-0">
                              {st.name.charAt(0)}
                            </span>
                          )}
                          <div>
                            <p className="font-bold text-[#172033] group-hover:text-[#07865F]">{st.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {isMain ? 'মূল দোকান · ' : ''}
                              {st.customDomain || `${st.slug}.shopmanagerbd.com`}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-[#172033]">{st.phone}</td>
                      <td className="py-3.5 px-4 font-mono-num text-[#172033]">{staffCount}</td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#172033]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#07865F]" />
                          অ্যাক্টিভ
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right relative">
                        <button
                          type="button"
                          onClick={() => setStoreMenuId(storeMenuId === st.id ? null : st.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {storeMenuId === st.id && (
                          <div className="absolute right-4 top-11 z-20 w-56 bg-white border border-[#E5E7EB] rounded-xl shadow-lg overflow-hidden text-left">
                            <div className="px-3.5 py-2.5 border-b border-[#E5E7EB] bg-[#F8FAFC]/60">
                              <p className="font-bold text-[#172033] truncate">{st.name}</p>
                              <p className="text-[11px] text-slate-400 font-mono-num truncate">
                                {st.customDomain || `${st.slug}.shopmanagerbd.com`}
                              </p>
                            </div>
                            <div className="py-1">
                              <button
                                type="button"
                                onClick={() => openStoreSettings(st)}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 font-medium text-[#172033]"
                              >
                                <StoreIcon className="w-3.5 h-3.5 text-slate-500" /> সেটিংস
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVisitStorefront(st)}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 font-medium text-[#172033]"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-slate-500" /> দোকান দেখুন
                              </button>
                              <button
                                type="button"
                                onClick={() => openStoreDomain(st)}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 font-medium text-[#172033]"
                              >
                                <Link2 className="w-3.5 h-3.5 text-slate-500" /> ডোমেইন
                              </button>
                              {st.id !== activeStore?.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    switchStore(st.id);
                                    setStoreMenuId(null);
                                    showToast(`${st.name} অ্যাক্টিভ করা হয়েছে।`, 'success');
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 font-medium text-[#07865F] border-t border-[#E5E7EB]"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> এই দোকানে সুইচ করুন
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create New Store Modal */}
        {newStoreModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">নতুন দোকান তৈরি করুন</h3>
                <button type="button" onClick={() => setNewStoreModal(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <form onSubmit={handleCreateNewStore} className="mt-4 space-y-3 text-xs">
                <div className="flex items-center gap-3 p-2.5 border border-[#E5E7EB] rounded-lg bg-slate-50/70">
                  <input
                    ref={newStoreLogoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleStoreLogoFile(e.target.files?.[0], 'new')}
                    className="hidden"
                  />
                  <div className="w-12 h-12 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {newStoreLogoUrl ? (
                      <img src={newStoreLogoUrl} alt="দোকানের ছবি" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#172033]">দোকানের ছবি (ঐচ্ছিক)</p>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => newStoreLogoInputRef.current?.click()}
                        className="px-2.5 py-1 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Upload className="w-3 h-3 text-[#07865F]" /> {newStoreLogoUrl ? 'বদলান' : 'গ্যালারি / পিসি থেকে দিন'}
                      </button>
                      {newStoreLogoUrl && (
                        <button
                          type="button"
                          onClick={() => setNewStoreLogoUrl('')}
                          className="text-[11px] text-red-600 font-semibold"
                        >
                          মুছুন
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">দোকানের নাম *</label>
                  <input
                    required
                    value={newStoreName}
                    onChange={(e) => {
                      setNewStoreName(e.target.value);
                      if (!newStoreSlug) setNewStoreSlug(createStoreSlug(e.target.value));
                    }}
                    placeholder="যেমন: আমার ফ্যাশন হাউস"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">দোকানের লিংক (Slug) *</label>
                  <input
                    required
                    value={newStoreSlug}
                    onChange={(e) => setNewStoreSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="amar-fashion"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">মোবাইল নম্বর *</label>
                  <input
                    required
                    value={newStorePhone}
                    onChange={(e) => setNewStorePhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ঠিকানা</label>
                  <input
                    value={newStoreAddress}
                    onChange={(e) => setNewStoreAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setNewStoreModal(false)}
                    className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={savingStore}
                    className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
                  >
                    {savingStore ? 'তৈরি হচ্ছে...' : 'দোকান তৈরি করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- FEATURES SECTION (image_453275fd.png) ---
  if (section === 'features') {
    const FEATURE_ROWS: Array<{
      key: keyof Store;
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
      checked: boolean;
    }> = [
      {
        key: 'posEnabled',
        title: 'দোকানে বিক্রি (POS)',
        desc: 'দোকানে বিক্রি আর রিসিপ্ট',
        icon: StoreIcon,
        checked: activeStore?.posEnabled ?? true,
      },
      {
        key: 'storefrontEnabled',
        title: 'নিজের অনলাইন দোকান',
        desc: 'নিজের ওয়েবসাইটে অর্ডার নেওয়া',
        icon: Globe,
        checked: activeStore?.storefrontEnabled ?? true,
      },
      {
        key: 'darazEnabled',
        title: 'দারাজ',
        desc: 'দারাজের অর্ডার আর স্টক এক জায়গায়',
        icon: ShoppingBag,
        checked: activeStore?.darazEnabled ?? true,
      },
      {
        key: 'deliveryManEnabled',
        title: 'নিজের ডেলিভারি ম্যান',
        desc: 'নিজের লোক দিয়ে ডেলিভারি',
        icon: Truck,
        checked: activeStore?.deliveryManEnabled ?? true,
      },
      {
        key: 'panelCallEnabled',
        title: 'কল সেন্টার',
        desc: 'প্যানেল থেকে কাস্টমারকে কল',
        icon: Phone,
        checked: activeStore?.panelCallEnabled ?? true,
      },
      {
        key: 'autoCallEnabled',
        title: 'অটো কল',
        desc: 'নতুন অর্ডারে নিজে থেকে কল',
        icon: PhoneCall,
        checked: activeStore?.autoCallEnabled ?? true,
      },
      {
        key: 'smsEnabled',
        title: 'এসএমএস',
        desc: 'কাস্টমারকে অর্ডারের এসএমএস',
        icon: MessageSquare,
        checked: activeStore?.smsEnabled ?? true,
      },
      {
        key: 'aiAssistantEnabled',
        title: 'AI সহকারী',
        desc: 'প্রশ্নের উত্তর আর কমেন্টের রিপ্লাই',
        icon: Sparkles,
        checked: activeStore?.aiAssistantEnabled ?? true,
      },
    ];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => openSection('hub')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> সেটিংসে ফিরে যান
        </button>

        <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          {FEATURE_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <div key={String(row.key)} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#172033]">{row.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{row.desc}</p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={row.checked}
                  onChange={(next) => handleToggleFeature(row.key, next, row.title)}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // --- CONFIRMATION SETTINGS SECTION (image_6b1f0479.png) ---
  if (section === 'confirmation') {
    const ASSIGNMENT_MODES: Array<{
      id: 'manual' | 'round_robin' | 'shared_list';
      title: string;
      desc: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      {
        id: 'manual',
        title: 'নিজে হাতে ভাগ করবো',
        desc: 'টিমের কাজ পেজ থেকে অর্ডার সিলেক্ট করে এজেন্টকে দেবেন',
        icon: Users,
      },
      {
        id: 'round_robin',
        title: 'পালাক্রমে',
        desc: 'নতুন অর্ডার যার হাতে কম আছে তার কাছে যাবে',
        icon: Users,
      },
      {
        id: 'shared_list',
        title: 'সবার এক লিস্ট',
        desc: 'যে আগে খোলে সে অর্ডারটা পায়',
        icon: StoreIcon,
      },
    ];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => openSection('hub')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> সেটিংসে ফিরে যান
        </button>

        <form onSubmit={handleSaveConfirmation} className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
            {/* Row 1: অর্ডার ভাগ */}
            <div className="p-6 grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-3">
                <h3 className="text-xs font-bold text-[#172033]">অর্ডার ভাগ</h3>
                <p className="text-[11px] text-slate-500 mt-1">নতুন অর্ডার কোন এজেন্টের কাছে যাবে</p>
              </div>
              <div className="lg:col-span-9 grid md:grid-cols-3 gap-3">
                {ASSIGNMENT_MODES.map((m) => {
                  const Icon = m.icon;
                  const active = assignmentMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAssignmentMode(m.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all relative ${
                        active
                          ? 'border-[#07865F] bg-emerald-50/40 ring-1 ring-[#07865F]'
                          : 'border-[#E5E7EB] bg-white hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border absolute top-3.5 right-3.5 flex items-center justify-center ${
                          active ? 'border-[#07865F] bg-[#07865F]' : 'border-slate-300'
                        }`}
                      >
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="flex items-start gap-2.5 pr-5">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-emerald-100 text-[#07865F]' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#172033]">{m.title}</p>
                          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{m.desc}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: কল করার নিয়ম */}
            <div className="p-6 grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-3">
                <h3 className="text-xs font-bold text-[#172033]">কল করার নিয়ম</h3>
                <p className="text-[11px] text-slate-500 mt-1">কতবার কল হবে, আর ফোন না ধরলে কী হবে</p>
              </div>
              <div className="lg:col-span-9 space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                      সর্বোচ্চ কতবার কল <span className="text-red-500">*</span>
                    </label>
                    <div className="flex border border-[#E5E7EB] rounded-lg overflow-hidden">
                      <input
                        type="number"
                        min="1"
                        max="20"
                        required
                        value={maxCalls}
                        onChange={(e) => setMaxCalls(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs font-mono-num focus:outline-none"
                      />
                      <span className="px-3 py-2 bg-[#F8FAFC] border-l border-[#E5E7EB] text-xs text-slate-600">
                        বার
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] mb-1.5">
                      কত মিনিট পর পর কল <span className="text-red-500">*</span>
                    </label>
                    <div className="flex border border-[#E5E7EB] rounded-lg overflow-hidden">
                      <input
                        type="number"
                        min="1"
                        max="1440"
                        required
                        value={callInterval}
                        onChange={(e) => setCallInterval(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs font-mono-num focus:outline-none"
                      />
                      <span className="px-3 py-2 bg-[#F8FAFC] border-l border-[#E5E7EB] text-xs text-slate-600">
                        মিনিট
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <ToggleSwitch checked={autoCancelNoAnswer} onChange={setAutoCancelNoAnswer} />
                  <div>
                    <p className="text-xs font-semibold text-[#172033]">সর্বোচ্চ কলের পরও না পেলে নিজে থেকে ক্যানসেল</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">কারণ হিসেবে লেখা হবে: ফোনে পাওয়া যায়নি</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: স্টক */}
            <div className="p-6 grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-3">
                <h3 className="text-xs font-bold text-[#172033]">স্টক</h3>
                <p className="text-[11px] text-slate-500 mt-1">স্টক কম থাকলে কনফার্ম করা যাবে কিনা</p>
              </div>
              <div className="lg:col-span-9">
                <div className="flex items-start gap-3">
                  <ToggleSwitch checked={allowLowStockConfirm} onChange={setAllowLowStockConfirm} />
                  <div>
                    <p className="text-xs font-semibold text-[#172033]">স্টক কম থাকলেও কনফার্ম করা যাবে</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">আগে অর্ডার নিয়ে পরে মাল আনলে চালু রাখুন</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfirm}
              className="px-5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
            >
              {savingConfirm ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // --- SMS SETTINGS SECTION (image_96f0d24a.png) ---
  if (section === 'sms') {
    const smsUsedCount = smsLogs.reduce((s, l) => s + (l.creditsUsed || 1), 0);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => openSection('hub')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> সেটিংসে ফিরে যান
          </button>
          <button
            type="button"
            onClick={() => setSmsHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold text-[#172033]"
          >
            <History className="w-3.5 h-3.5 text-slate-500" /> এসএমএস হিস্ট্রি
          </button>
        </div>

        {/* Status Banner */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#172033]">
                {smsServiceEnabled ? 'এসএমএস সেবা চালু আছে' : 'এসএমএস সেবা বন্ধ আছে'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                {activeStore?.smsCredits ?? 0} ক্রেডিট বাকি · এই মাসে খরচ {smsUsedCount} ক্রেডিট
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleSmsService}
            className="px-3.5 py-1.5 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold text-[#172033]"
          >
            {smsServiceEnabled ? '⊘ ইনঅ্যাক্টিভ করুন' : '✓ চালু করুন'}
          </button>
        </div>

        {/* Customer SMS Triggers */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          <div className="px-5 py-4">
            <h3 className="text-xs font-bold text-[#172033]">কাস্টমার কখন এসএমএস পাবে</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">যেটা চালু রাখবেন, সেটা হলে কাস্টমার এসএমএস পাবেন</p>
          </div>
          {DEFAULT_SMS_EVENTS.map((ev) => (
            <div key={ev.key} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#172033]">{ev.label}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplateKey({ key: ev.key, label: ev.label });
                    setTemplateDraft(smsTemplatesMap[ev.key] || ev.defaultTemplate);
                  }}
                  className="p-1.5 text-slate-400 hover:text-[#07865F] rounded"
                  title="এসএমএস মেসেজ এডিট করুন"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <ToggleSwitch
                  checked={Boolean(smsSettingsMap[ev.key])}
                  onChange={(next) => handleToggleSmsEvent(ev.key, next)}
                  disabled={!smsServiceEnabled}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Owner SMS Alerts */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          <div className="px-5 py-4">
            <h3 className="text-xs font-bold text-[#172033]">মালিকের কাছে এসএমএস সতর্কতা</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">জরুরি কিছু হলে আপনার মোবাইলে এসএমএস যাবে।</p>
          </div>
          {OWNER_SMS_ALERTS.map((ev) => (
            <div key={ev.key} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#172033]">{ev.label}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplateKey({ key: ev.key, label: ev.label });
                    setTemplateDraft(smsTemplatesMap[ev.key] || ev.defaultTemplate);
                  }}
                  className="p-1.5 text-slate-400 hover:text-[#07865F] rounded"
                  title="টেমপ্লেট এডিট করুন"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <ToggleSwitch
                  checked={Boolean(smsSettingsMap[ev.key])}
                  onChange={(next) => handleToggleSmsEvent(ev.key, next)}
                  disabled={!smsServiceEnabled}
                />
              </div>
            </div>
          ))}
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#172033]">সতর্কতা যাবে এই নম্বরে</p>
              <p className="text-[11px] text-slate-500 mt-0.5">খালি রাখলে মালিকের নম্বরে যাবে</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={ownerAlertPhone}
                onChange={(e) => setOwnerAlertPhone(e.target.value)}
                onBlur={handleSaveOwnerPhone}
                placeholder="01XXX-XXXXXX"
                className="w-44 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-mono-num focus:outline-none focus:border-[#07865F]"
              />
              <button
                type="button"
                onClick={handleSaveOwnerPhone}
                className="px-3 py-1.5 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
              >
                সেভ
              </button>
            </div>
          </div>
        </div>

        {/* Edit SMS Template Modal */}
        {editingTemplateKey && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">এসএমএস টেমপ্লেট — {editingTemplateKey.label}</h3>
                <button type="button" onClick={() => setEditingTemplateKey(null)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <form onSubmit={handleSaveTemplate} className="mt-4 space-y-3 text-xs">
                <textarea
                  rows={4}
                  value={templateDraft}
                  onChange={(e) => setTemplateDraft(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
                <p className="text-[11px] text-slate-500">
                  ভ্যারিয়েবল ব্যবহার করতে পারেন: {'{customer}'}, {'{order}'}, {'{amount}'}, {'{tracking}'}, {'{store}'}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTemplateKey(null)}
                    className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                  >
                    বাতিল
                  </button>
                  <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                    সেভ করুন
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* SMS History Modal */}
        {smsHistoryOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-xl w-full p-5 shadow-2xl space-y-3 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">এসএমএস হিস্ট্রি</h3>
                <button type="button" onClick={() => setSmsHistoryOpen(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              {smsLogs.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">এখনো কোনো এসএমএস পাঠানো হয়নি</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB] text-xs">
                  {smsLogs.map((l) => (
                    <div key={l.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num font-bold text-[#172033]">{l.recipientPhone}</span>
                        <span className="text-[11px] text-slate-400">{formatDateBD(l.createdAt)}</span>
                      </div>
                      <p className="text-slate-600">{l.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- WEBSITE INTEGRATIONS SECTION (image_56ee4d19.png) ---
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => openSection('hub')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> সেটিংসে ফিরে যান
      </button>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172033]">যুক্ত ওয়েবসাইট</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">এই সাইটগুলোর অর্ডার নিজে থেকে এখানে আসে</p>
          </div>
          <button
            type="button"
            onClick={() => setSiteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" /> ওয়েবসাইট যুক্ত করুন
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-slate-500">
              <tr>
                <th className="py-2.5 px-5 font-semibold">সাইট</th>
                <th className="py-2.5 px-4 font-semibold">স্ট্যাটাস</th>
                <th className="py-2.5 px-4 font-semibold">শেষ অর্ডার</th>
                <th className="py-2.5 px-5 font-semibold text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {websites.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-14 px-4 text-center">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mx-auto mb-2.5">
                      <Link2 className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-bold text-[#172033]">এখনো কোনো সাইট যুক্ত হয়নি।</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      উপরে ডানের বোতাম চেপে আপনার ওয়েবসাইট যুক্ত করুন, অর্ডার নিজে থেকে এখানে আসবে
                    </p>
                  </td>
                </tr>
              ) : (
                websites.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <p className="font-bold text-[#172033]">{w.name}</p>
                      <p className="text-[11px] font-mono-num text-slate-400">
                        {w.url} · <span className="uppercase">{w.platform}</span>
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className={`w-1.5 h-1.5 rounded-full ${w.active ? 'bg-[#07865F]' : 'bg-slate-400'}`} />
                        {w.active ? 'যুক্ত আছে' : 'বন্ধ'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{w.lastOrderAt || 'এখনো অর্ডার আসেনি'}</td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'connected_websites', w.id))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Website Modal */}
      {siteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ওয়েবসাইট যুক্ত করুন</h3>
              <button type="button" onClick={() => setSiteModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddWebsite} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">সাইটের নাম *</label>
                <input
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="যেমন: আমার ওয়ার্ডপ্রেস শপ"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">ওয়েবসাইট লিংক (URL) *</label>
                <input
                  required
                  type="url"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://myshop.com"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">প্ল্যাটফর্ম</label>
                <select
                  value={sitePlatform}
                  onChange={(e) => setSitePlatform(e.target.value as ConnectedWebsiteRecord['platform'])}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="woocommerce">WooCommerce (WordPress)</option>
                  <option value="shopify">Shopify</option>
                  <option value="custom">Custom Website (REST API)</option>
                  <option value="landing">Landing Page</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSiteModalOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  যুক্ত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};


// 3. Subscription & Billing Page
const PLANS: { id: PlanId; name: string; price: number; features: string[] }[] = [
  { id: 'free_trial', name: 'ফ্রি ট্রায়াল', price: 0, features: ['মাসিক ৩০টি অর্ডার', '১টি স্টাফ অ্যাকাউন্ট', '৫০ SMS ক্রেডিট'] },
  { id: 'starter', name: 'স্টার্টার', price: 790, features: ['মাসিক ১,০০০ অর্ডার', '৩টি স্টাফ অ্যাকাউন্ট', 'সব কুরিয়ার ও AI পার্সার'] },
  { id: 'business', name: 'বিজনেস', price: 1990, features: ['আনলিমিটেড অর্ডার', '১০টি স্টাফ অ্যাকাউন্ট', 'POS + অনলাইন শপ + Webhook'] },
  { id: 'enterprise', name: 'এন্টারপ্রাইজ', price: 4500, features: ['মাল্টি-স্টোর ও কাস্টম ডোমেইন', 'আনলিমিটেড স্টাফ', 'ডেডিকেটেড সাপোর্ট'] },
];

export const SubscriptionPage: React.FC = () => {
  const { activeStore, user, refreshStores } = useAuth();
  const { showToast } = useToast();
  const [gateway, setGateway] = useState<'bkash' | 'nagad' | 'sslcommerz'>('bkash');
  const [processingPlan, setProcessingPlan] = useState<PlanId | null>(null);

  const handleSubscribe = async (plan: (typeof PLANS)[number]) => {
    if (!activeStore || !user) return;
    setProcessingPlan(plan.id);
    try {
      let txRef = `FREE-${Date.now()}`;
      let notice = 'প্ল্যান আপডেট হয়েছে।';

      if (plan.price > 0) {
        const resp = await fetch('/api/payments/create-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gateway, amount: plan.price, purpose: 'subscription', plan: plan.id }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'পেমেন্ট তৈরি ব্যর্থ');
        txRef = data.txRef;
        notice = data.notice;

        const payId = createSafeId('pay');
        await setDoc(doc(db, 'payments', payId), {
          id: payId,
          storeId: activeStore.id,
          ownerUid: user.uid,
          amount: plan.price,
          gateway,
          txRef,
          purpose: `Subscription: ${plan.name}`,
          status: data.verifiedByGateway ? 'verified' : 'sandbox_demo',
          createdAt: serverTimestamp(),
        });
      }

      const subId = createSafeId('sub');
      await setDoc(doc(db, 'subscriptions', subId), {
        id: subId,
        storeId: activeStore.id,
        ownerUid: user.uid,
        plan: plan.id,
        billingCycle: 'monthly',
        amount: plan.price,
        status: plan.price === 0 ? 'trial' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'stores', activeStore.id), {
        plan: plan.id,
        subscriptionStatus: plan.price === 0 ? 'trial' : 'active',
        updatedAt: serverTimestamp(),
      });

      await refreshStores();
      showToast(`${plan.name} প্ল্যান সক্রিয় হয়েছে`, 'success', notice);
    } catch (err) {
      showToast('সাবস্ক্রিপশন আপডেট ব্যর্থ', 'error', err instanceof Error ? err.message : '');
    } finally {
      setProcessingPlan(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">সাবস্ক্রিপশন, প্ল্যান ও বিলিং</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          আপনার বর্তমান প্ল্যান ও ক্রেডিট ব্যালেন্স পরিচালনা করুন
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p>
          লাইভ bKash, Nagad বা SSLCommerz মার্চেন্ট কী `.env`-এ যুক্ত না থাকলে পেমেন্ট যাচাইকরণ <strong>Demo Sandbox Mode</strong> হিসেবে রেকর্ড হবে।
        </p>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <CreditCard className="w-5 h-5 text-[#07865F]" />
          <div>
            <p className="text-slate-500">বর্তমান সক্রিয় প্ল্যান</p>
            <p className="text-sm font-bold text-[#172033] uppercase">
              {activeStore?.plan} · {activeStore?.subscriptionStatus}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold">পেমেন্ট মাধ্যম:</span>
          {(['bkash', 'nagad', 'sslcommerz'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGateway(g)}
              className={`px-3 py-1.5 rounded-lg font-semibold uppercase ${
                gateway === g ? 'bg-[#07865F] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PLANS.map((p) => {
          const isCurrent = activeStore?.plan === p.id;
          return (
            <div
              key={p.id}
              className={`bg-white border rounded-xl p-5 flex flex-col justify-between ${
                isCurrent ? 'border-[#07865F] ring-1 ring-[#07865F]' : 'border-[#E5E7EB]'
              }`}
            >
              <div>
                <h3 className="text-sm font-bold text-[#172033]">{p.name}</h3>
                <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-2">
                  {formatBDT(p.price)}
                  <span className="text-xs font-normal text-slate-500">/মাস</span>
                </p>
                <ul className="mt-4 space-y-2 text-xs text-slate-600">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#07865F] shrink-0" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || processingPlan === p.id}
                onClick={() => handleSubscribe(p)}
                className={`mt-5 w-full py-2 rounded-lg text-xs font-semibold ${
                  isCurrent
                    ? 'bg-emerald-50 text-[#07865F]'
                    : 'bg-[#07865F] hover:bg-[#066d4d] text-white'
                }`}
              >
                {isCurrent ? 'বর্তমান প্ল্যান' : processingPlan === p.id ? 'প্রসেস হচ্ছে...' : 'নির্বাচন করুন'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 4. Support & Video Guides Page
const VIDEO_GUIDES = [
  { id: 'g1', title: 'কিভাবে ৫ মিনিটে দোকান সেটআপ ও প্রথম অর্ডার তৈরি করবেন', duration: '০৪:২০', steps: ['দোকানের ডেলিভারি চার্জ সেট করুন', 'প্রোডাক্ট ও স্টক যোগ করুন', 'মেসেজ পেস্ট করে AI দিয়ে অর্ডার তৈরি করুন'] },
  { id: 'g2', title: 'কনফার্মেশন ডেস্ক ও ফ্রড চেক ব্যবহারের নিয়ম', duration: '০৩:৪৫', steps: ['পেন্ডিং অর্ডার সিরিয়ালি কল করুন', 'গ্রাহকের পুরনো ডেলিভারি-রিটার্ন ঝুঁকি দেখুন', '১ ক্লিকে কনফার্ম বা ক্যানসেল করুন'] },
  { id: 'g3', title: 'Steadfast, Pathao ও RedX কুরিয়ার বুকিং ও COD হিসাব', duration: '০৫:১০', steps: ['কনফার্মড অর্ডার কুরিয়ারে পাঠান', 'লেবেল প্রিন্ট করুন', 'COD টাকা কুরিয়ার হিসাব পেজে মিলিয়ে নিন'] },
];

export const SupportPage: React.FC = () => {
  const { activeStore, user } = useAuth();
  const { showToast } = useToast();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('অর্ডার/কুরিয়ার');
  const [message, setMessage] = useState('');
  const [activeGuide, setActiveGuide] = useState<(typeof VIDEO_GUIDES)[number] | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'support_tickets'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setTickets(snap.docs.map((d) => d.data() as SupportTicket)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'support_tickets')
    );
    return unsub;
  }, [user?.uid]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !user || !subject.trim() || !message.trim()) return;
    const id = createSafeId('tkt');
    await setDoc(doc(db, 'support_tickets', id), {
      id,
      storeId: activeStore.id,
      userId: user.uid,
      storeName: activeStore.name,
      subject: subject.trim(),
      category,
      message: message.trim(),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSubject('');
    setMessage('');
    showToast('সাপোর্ট টিকেট সাবমিট হয়েছে!', 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">সাপোর্ট ও বাংলা ভিডিও গাইড</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          টিউটোরিয়াল দেখুন অথবা যেকোনো সমস্যার জন্য সরাসরি সাপোর্ট টিকেট খুলুন
        </p>
      </div>

      {/* Video Guides */}
      <div className="grid md:grid-cols-3 gap-4">
        {VIDEO_GUIDES.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setActiveGuide(g)}
            className="bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-xl p-4 text-left space-y-2 transition-colors"
          >
            <div className="flex items-center justify-between text-[#07865F]">
              <PlaySquare className="w-6 h-6" />
              <span className="text-xs font-mono-num font-semibold">{g.duration}</span>
            </div>
            <p className="text-xs font-bold text-[#172033]">{g.title}</p>
            <p className="text-[11px] text-[#07865F] font-semibold">গাইড দেখুন →</p>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={handleCreateTicket} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#07865F]" /> নতুন সাপোর্ট টিকেট খুলুন
          </h3>
          <div>
            <label className="block font-semibold mb-1">বিষয় *</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="আপনার সমস্যার সংক্ষিপ্ত শিরোনাম"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">বিভাগ</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
            >
              <option>অর্ডার/কুরিয়ার</option>
              <option>বিলিং ও পেমেন্ট</option>
              <option>API ও ইন্টিগ্রেশন</option>
              <option>অন্যান্য</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">বিস্তারিত *</label>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
            টিকেট পাঠান
          </button>
        </form>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold">আপনার সাপোর্ট টিকেট ({tickets.length})</h3>
          <div className="divide-y divide-[#E5E7EB] text-xs">
            {tickets.length === 0 ? (
              <p className="py-8 text-center text-slate-400">কোনো টিকেট নেই</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#172033]">{t.subject}</span>
                    <span className="px-2 py-0.5 bg-slate-100 rounded font-semibold">{t.status}</span>
                  </div>
                  <p className="text-slate-600">{t.message}</p>
                  {t.adminReply && (
                    <p className="p-2 bg-emerald-50 text-[#07865F] rounded mt-1">
                      <strong>অ্যাডমিন উত্তর:</strong> {t.adminReply}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">{formatDateBD(t.createdAt)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {activeGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">{activeGuide.title}</h3>
              <button type="button" onClick={() => setActiveGuide(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4">
              {activeGuide.steps.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => setActiveGuide(null)}
              className="w-full py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
