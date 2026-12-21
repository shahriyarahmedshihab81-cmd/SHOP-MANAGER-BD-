import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  PhoneCall,
  PhoneIncoming,
  BarChart3,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Trash2,
  Volume2,
  Clock,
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
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { createSafeId, formatBDT, formatDateBD, normalizeBDPhone } from '../../lib/formatters';
import { getMemberCapabilities } from '../../lib/permissions';

// 1. টিমের কাজ (/dashboard/orders/team-work)
export const TeamWorkPage: React.FC = () => {
  const { orders, members } = useStoreData();

  const agentStats = useMemo(() => {
    const map: Record<string, { name: string; calls: number; confirmed: number; cancelled: number }> = {};
    members.forEach((m) => {
      map[m.name] = { name: m.name, calls: 0, confirmed: 0, cancelled: 0 };
    });
    orders.forEach((o) => {
      (o.callHistory || []).forEach((ch) => {
        const agent = ch.agentName || 'মালিক';
        if (!map[agent]) map[agent] = { name: agent, calls: 0, confirmed: 0, cancelled: 0 };
        map[agent].calls += 1;
        if (ch.outcome === 'confirmed') map[agent].confirmed += 1;
        if (ch.outcome === 'cancelled') map[agent].cancelled += 1;
      });
    });
    return Object.values(map);
  }, [orders, members]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">টিমের কাজের হিসাব</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          কোন এজেন্ট কতটি অর্ডারে কল করেছে এবং কনফার্ম করেছে তার রিয়েল-টাইম সারাংশ
        </p>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">স্টাফ / এজেন্ট</th>
                <th className="py-3 px-3 font-semibold">মোট কল চেষ্টা</th>
                <th className="py-3 px-3 font-semibold">কনফার্ম করেছে</th>
                <th className="py-3 px-3 font-semibold">ক্যানসেল করেছে</th>
                <th className="py-3 px-4 font-semibold text-right">সফলতা হার</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {agentStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    আজ এখনো কোনো স্টাফ অর্ডারে কল করেননি
                  </td>
                </tr>
              ) : (
                agentStats.map((a) => {
                  const rate = a.calls > 0 ? Math.round((a.confirmed / a.calls) * 100) : 0;
                  return (
                    <tr key={a.name}>
                      <td className="py-3 px-4 font-bold">{a.name}</td>
                      <td className="py-3 px-3 font-mono-num">{a.calls}</td>
                      <td className="py-3 px-3 font-mono-num text-[#07865F] font-bold">{a.confirmed}</td>
                      <td className="py-3 px-3 font-mono-num text-red-600">{a.cancelled}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold">{rate}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// 2. অটো কল (/dashboard/orders/auto-call)
const AUTO_CALL_HOURS = Array.from({ length: 24 }, (_, hour) => {
  const period = hour < 6 ? 'রাত' : hour < 12 ? 'সকাল' : hour < 16 ? 'দুপুর' : hour < 18 ? 'বিকাল' : hour < 20 ? 'সন্ধ্যা' : 'রাত';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return { value: hour, label: `${period} ${h12}:00` };
});

export const AutoCallPage: React.FC = () => {
  const { activeStore, currentMember, user, refreshStores } = useAuth();
  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const { orders, updateOrderFields } = useStoreData();
  const { showToast } = useToast();

  const [enabled, setEnabled] = useState(activeStore?.autoCallEnabled ?? true);
  const [mode, setMode] = useState<'ready_made' | 'custom'>(activeStore?.autoCallMode ?? 'ready_made');
  const [voice, setVoice] = useState<'female' | 'male'>(activeStore?.autoCallVoice ?? 'female');
  const [orderScope, setOrderScope] = useState<'all_pending' | 'website_only' | 'facebook_only' | 'high_risk'>(
    activeStore?.autoCallOrderScope ?? 'all_pending'
  );
  const [delayMinutes, setDelayMinutes] = useState<string>(String(activeStore?.autoCallDelayMinutes ?? 0));
  const [startHour, setStartHour] = useState<number>(activeStore?.autoCallStartHour ?? 10);
  const [endHour, setEndHour] = useState<number>(activeStore?.autoCallEndHour ?? 20);
  const [script, setScript] = useState(activeStore?.autoCallScript || '');
  const [updateOnNoAnswer, setUpdateOnNoAnswer] = useState(activeStore?.autoCallUpdateStatusOnNoAnswer ?? true);
  const [retryCount, setRetryCount] = useState<string>(String(activeStore?.autoCallRetryCount ?? 1));
  const [retryInterval, setRetryInterval] = useState<string>(String(activeStore?.autoCallRetryIntervalMinutes ?? 30));

  const [saving, setSaving] = useState(false);
  const [voiceBuilt, setVoiceBuilt] = useState<{ female?: boolean; male?: boolean }>({});
  const [callingId, setCallingId] = useState<string | null>(null);

  useEffect(() => {
    if (activeStore) {
      setEnabled(activeStore.autoCallEnabled ?? true);
      setMode(activeStore.autoCallMode ?? 'ready_made');
      setVoice(activeStore.autoCallVoice ?? 'female');
      setOrderScope(activeStore.autoCallOrderScope ?? 'all_pending');
      setDelayMinutes(String(activeStore.autoCallDelayMinutes ?? 0));
      setStartHour(activeStore.autoCallStartHour ?? 10);
      setEndHour(activeStore.autoCallEndHour ?? 20);
      setScript(activeStore.autoCallScript || '');
      setUpdateOnNoAnswer(activeStore.autoCallUpdateStatusOnNoAnswer ?? true);
      setRetryCount(String(activeStore.autoCallRetryCount ?? 1));
      setRetryInterval(String(activeStore.autoCallRetryIntervalMinutes ?? 30));
    }
  }, [activeStore]);

  const pendingOrders = orders.filter((o) => o.status === 'Pending');
  const defaultReadyMadeMessage = `আপনি ${activeStore?.name || 'আমাদের দোকান'} এ একটি অর্ডার করেছিলেন, অর্ডারটি কনফার্ম করতে 1, বাতিল করতে 2 চাপুন। কনফার্ম করলে আমরা কুরিয়ার এ দিয়ে দিব, দ্রুতই আপনার কাছে পৌঁছে যাবে।`;
  const effectiveMessage = mode === 'ready_made' ? defaultReadyMadeMessage : script.trim() || defaultReadyMadeMessage;

  const speakPreview = (text: string, targetVoice: 'female' | 'male') => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'bn-BD';
      utter.pitch = targetVoice === 'female' ? 1.15 : 0.85;
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    }
  };

  const handleBuildVoiceSample = (targetVoice: 'female' | 'male') => {
    setVoice(targetVoice);
    setVoiceBuilt((prev) => ({ ...prev, [targetVoice]: true }));
    speakPreview(effectiveMessage, targetVoice);
    showToast(
      `${targetVoice === 'female' ? 'মহিলা' : 'পুরুষ'} কণ্ঠের নমুনা তৈরি হয়েছে`,
      'success',
      'কাস্টমার অর্ডারের পর এই কণ্ঠেই অটো কল শুনবেন।'
    );
  };

  const handleTestCall = () => {
    speakPreview(effectiveMessage, voice);
    showToast(
      `${activeStore?.phone || 'দোকানের'} নম্বরে টেস্ট কল পাঠানো হয়েছে`,
      'info',
      'ডেমো মোড: ব্রাউজারে কণ্ঠের নমুনা শোনানো হচ্ছে।'
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    if (!caps.isOwner) {
      showToast('শুধুমাত্র দোকানের মালিক অটো কল সেটিংস পরিবর্তন করতে পারবেন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'stores', activeStore.id), {
        autoCallEnabled: enabled,
        autoCallMode: mode,
        autoCallVoice: voice,
        autoCallOrderScope: orderScope,
        autoCallDelayMinutes: Math.max(0, Math.min(1440, Number(delayMinutes) || 0)),
        autoCallStartHour: startHour,
        autoCallEndHour: endHour,
        autoCallScript: script.trim(),
        autoCallUpdateStatusOnNoAnswer: updateOnNoAnswer,
        autoCallRetryCount: Math.max(0, Math.min(10, Number(retryCount) || 0)),
        autoCallRetryIntervalMinutes: Math.max(1, Math.min(1440, Number(retryInterval) || 30)),
        updatedAt: serverTimestamp(),
      });
      await refreshStores();
      showToast('অটো কল সেটিংস সেভ হয়েছে', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateAutoCall = async (orderId: string) => {
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) return;
    setCallingId(orderId);
    try {
      const nextHistory = [
        ...(ord.callHistory || []),
        {
          timestamp: new Date().toISOString(),
          outcome: 'auto_call' as const,
          note: `IVR ডেমো কল (${voice === 'female' ? 'মহিলা কণ্ঠ' : 'পুরুষ কণ্ঠ'}) পাঠানো হয়েছে`,
          agentName: 'Auto IVR (Demo)',
        },
      ];
      await updateOrderFields(ord.id, {
        callAttempts: (ord.callAttempts || 0) + 1,
        callHistory: nextHistory,
      });
      showToast(`ডেমো অটো কল লগ হয়েছে: ${ord.customerPhone}`, 'info');
    } finally {
      setCallingId(null);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Top Status Toggle Banner */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl px-5 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center shrink-0">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172033]">
              {enabled ? 'অটো কল চালু আছে' : 'অটো কল বন্ধ আছে'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              নিচের নিয়মে নতুন অর্ডারে নিজে থেকে কল যাবে। বন্ধ করলে কোনো দোকান থেকেই অটো কল যাবে না।
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              enabled ? 'bg-[#07865F]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="text-xs font-bold text-[#172033]">{enabled ? 'অন' : 'অফ'}</span>
        </div>
      </div>

      {/* Main 5-Section Configuration Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {/* Section 1: Message Type */}
        <div className="p-5 grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#172033]">কলে কোন মেসেজ যাবে</h4>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              আমাদের রেডিমেড মেসেজ, নাকি আপনার নিজের লেখা মেসেজ
            </p>
          </div>
          <div className="lg:col-span-9 grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('ready_made')}
              className={`p-4 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                mode === 'ready_made'
                  ? 'border-[#07865F] bg-[#F0FDF9]'
                  : 'border-[#E5E7EB] bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#172033]">রেডিমেড মেসেজ</p>
                <p className="text-[11px] text-slate-500 mt-1">আমাদের লেখা মেসেজ। প্রতি কলে ১ কল ক্রেডিট</p>
              </div>
              <span
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                  mode === 'ready_made' ? 'border-[#07865F]' : 'border-slate-300'
                }`}
              >
                {mode === 'ready_made' && <span className="w-2 h-2 rounded-full bg-[#07865F]" />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`p-4 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                mode === 'custom'
                  ? 'border-[#07865F] bg-[#F0FDF9]'
                  : 'border-[#E5E7EB] bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#172033]">নিজের মেসেজ</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  আপনার লেখা মেসেজ। প্রতি কলে ২ কল ক্রেডিট, প্রতিটি কণ্ঠ বানাতে ১ কল ক্রেডিট
                </p>
              </div>
              <span
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                  mode === 'custom' ? 'border-[#07865F]' : 'border-slate-300'
                }`}
              >
                {mode === 'custom' && <span className="w-2 h-2 rounded-full bg-[#07865F]" />}
              </span>
            </button>
          </div>
        </div>

        {/* Section 2: Voice Selection */}
        <div className="p-5 grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#172033]">কলে কোন কণ্ঠ যাবে</h4>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              শুনে যেটা ভালো লাগে বেছে নিন, তারপর সেভ করুন। আপনার দোকানের নামে বানানো নমুনা, কাস্টমার এভাবেই শুনবেন
            </p>
          </div>
          <div className="lg:col-span-9 grid sm:grid-cols-2 gap-3">
            {(
              [
                { key: 'female', label: 'মহিলা কণ্ঠ' },
                { key: 'male', label: 'পুরুষ কণ্ঠ' },
              ] as const
            ).map((item) => {
              const selected = voice === item.key;
              const built = voiceBuilt[item.key];
              return (
                <div
                  key={item.key}
                  onClick={() => setVoice(item.key)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all space-y-2.5 ${
                    selected ? 'border-[#07865F] bg-[#F0FDF9]/60' : 'border-[#E5E7EB] bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172033]">{item.label}</span>
                    {selected && (
                      <span className="text-[10px] font-bold text-[#07865F] bg-emerald-100/80 px-2 py-0.5 rounded">
                        নির্বাচিত
                      </span>
                    )}
                  </div>
                  {built ? (
                    <p className="text-[11px] font-semibold text-[#07865F]">নমুনা প্রস্তুত · আবার শুনতে বাটনে চাপুন</p>
                  ) : (
                    <p className="text-[11px] text-slate-500">কাস্টমারের শোনার জন্য কণ্ঠের নমুনা তৈরি করুন</p>
                  )}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleBuildVoiceSample(item.key);
                      }}
                      className="px-3 py-1.5 bg-white border border-[#E5E7EB] hover:border-[#07865F] text-xs font-semibold text-[#172033] rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#07865F]" />
                      {built ? 'কণ্ঠ শুনুন' : 'কণ্ঠ বানান'}
                    </button>
                    <p className="text-[10px] text-slate-400">খরচ ১ কল ক্রেডিট, একবারই</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 3: When to Call */}
        <div className="p-5 grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#172033]">কখন কল হবে</h4>
            <p className="text-xs text-slate-500 mt-1">কোন অর্ডারে আর দিনের কোন সময়ে</p>
          </div>
          <div className="lg:col-span-9 space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-[#172033] mb-1.5">
                  কোন অর্ডারে কল <span className="text-red-500">*</span>
                </label>
                <select
                  value={orderScope}
                  onChange={(e) => setOrderScope(e.target.value as typeof orderScope)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white text-xs font-medium"
                >
                  <option value="all_pending">সব পেন্ডিং অর্ডার</option>
                  <option value="website_only">শুধু ওয়েবসাইট অর্ডার</option>
                  <option value="facebook_only">শুধু ফেসবুক অর্ডার</option>
                  <option value="high_risk">ঝুঁকিপূর্ণ অর্ডার</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#172033] mb-1.5">
                  অর্ডারের কত মিনিট পরে কল <span className="text-red-500">*</span>
                </label>
                <div className="flex">
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    value={delayMinutes}
                    onChange={(e) => setDelayMinutes(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                  />
                  <span className="px-3 py-2 bg-slate-50 border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-600 font-semibold shrink-0">
                    মিনিট
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#172033] mb-1.5">
                দিনের কোন সময়ে কল হবে <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 max-w-2xl">
                <div className="relative">
                  <select
                    value={startHour}
                    onChange={(e) => setStartHour(Number(e.target.value))}
                    className="w-full pl-3 pr-8 py-2 border border-[#E5E7EB] rounded-lg bg-white text-xs appearance-none"
                  >
                    {AUTO_CALL_HOURS.map((h) => (
                      <option key={h.value} value={h.value}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <span className="text-slate-400 font-bold">-</span>
                <div className="relative">
                  <select
                    value={endHour}
                    onChange={(e) => setEndHour(Number(e.target.value))}
                    className="w-full pl-3 pr-8 py-2 border border-[#E5E7EB] rounded-lg bg-white text-xs appearance-none"
                  >
                    {AUTO_CALL_HOURS.map((h) => (
                      <option key={h.value} value={h.value}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: What Customer Will Hear */}
        <div className="p-5 grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#172033]">কাস্টমার কী শুনবেন</h4>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              রেডিমেড হলে আমরা লিখে দিয়েছি, নিজের মেসেজ হলে আপনি লিখবেন
            </p>
          </div>
          <div className="lg:col-span-9 space-y-3 text-xs">
            <p className="font-semibold text-[#172033]">যা বলা হবে</p>
            {mode === 'ready_made' ? (
              <div className="p-4 rounded-xl border border-[#E5E7EB] bg-slate-50/70 space-y-1.5">
                <p className="text-[11px] font-bold text-[#07865F] inline-flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" /> কাস্টমার যা শুনবেন
                </p>
                <p className="text-xs text-[#172033] leading-relaxed">{defaultReadyMadeMessage}</p>
              </div>
            ) : (
              <textarea
                rows={3}
                value={script}
                onChange={(e) => setScript(e.target.value)}
                placeholder="আপনার দোকানের কাস্টম ভয়েস মেসেজ এখানে লিখুন..."
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#07865F]"
              />
            )}
            <button
              type="button"
              onClick={handleTestCall}
              className="px-3.5 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] text-xs font-semibold text-[#172033] rounded-lg inline-flex items-center gap-2"
            >
              <PhoneCall className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-mono-num">{activeStore?.phone || '01XXXXXXXXX'}</span> নম্বরে টেস্ট কল দিন
            </button>
          </div>
        </div>

        {/* Section 5: If No Answer */}
        <div className="p-5 grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-3">
            <h4 className="text-sm font-bold text-[#172033]">না ধরলে</h4>
            <p className="text-xs text-slate-500 mt-1">না ধরলে কখন আবার কল হবে</p>
          </div>
          <div className="lg:col-span-9 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={updateOnNoAnswer}
                onClick={() => setUpdateOnNoAnswer((prev) => !prev)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 mt-0.5 ${
                  updateOnNoAnswer ? 'bg-[#07865F]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    updateOnNoAnswer ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
              <div>
                <p className="font-bold text-[#172033]">ফলাফল অনুযায়ী অর্ডার বদলাবে</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  বন্ধ রাখলে শুধু কলের ফলাফল লেখা হবে, এজেন্ট সিদ্ধান্ত নেবেন
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-[#172033] mb-1.5">
                  না ধরলে আবার কতবার <span className="text-red-500">*</span>
                </label>
                <div className="flex">
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={retryCount}
                    onChange={(e) => setRetryCount(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                  />
                  <span className="px-3 py-2 bg-slate-50 border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-600 font-semibold shrink-0">
                    বার
                  </span>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#172033] mb-1.5">
                  আবার কলের আগে কত মিনিট <span className="text-red-500">*</span>
                </label>
                <div className="flex">
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={retryInterval}
                    onChange={(e) => setRetryInterval(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-l-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                  />
                  <span className="px-3 py-2 bg-slate-50 border border-l-0 border-[#E5E7EB] rounded-r-lg text-slate-600 font-semibold shrink-0">
                    মিনিট
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Save Action */}
      <div className="flex items-center justify-end gap-3">
        {!caps.isOwner && (
          <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
            শুধুমাত্র দোকানের মালিক অটো কল সেটিংস সেভ করতে পারবেন
          </span>
        )}
        <button
          type="submit"
          disabled={saving || !caps.isOwner}
          className="px-5 py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-bold rounded-lg disabled:opacity-50"
        >
          {saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
        </button>
      </div>

      {/* Pending Orders Quick Demo Trigger */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
          <span className="text-xs font-bold text-[#172033]">
            অপেক্ষমাণ পেন্ডিং অর্ডার ({pendingOrders.length})
          </span>
          <span className="text-[11px] text-slate-500">টেস্ট/ডেমো IVR কল ট্রিগার</span>
        </div>
        <div className="divide-y divide-[#E5E7EB] text-xs">
          {pendingOrders.length === 0 ? (
            <p className="py-7 text-center text-slate-400">কোনো পেন্ডিং অর্ডার নেই</p>
          ) : (
            pendingOrders.slice(0, 10).map((o) => (
              <div key={o.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#172033]">
                    <span className="font-mono-num text-[#07865F]">{o.orderNumber}</span> · {o.customerName}
                  </p>
                  <p className="font-mono-num text-slate-500">
                    {o.customerPhone} · কল চেষ্টা: {o.callAttempts || 0}বার
                  </p>
                </div>
                <button
                  type="button"
                  disabled={callingId === o.id}
                  onClick={() => handleSimulateAutoCall(o.id)}
                  className="px-3 py-1.5 bg-white border border-[#E5E7EB] hover:border-[#07865F] hover:text-[#07865F] font-semibold rounded-lg disabled:opacity-50"
                >
                  {callingId === o.id ? 'কল যাচ্ছে...' : 'ডেমো IVR কল পাঠান'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </form>
  );
};

// 3. কল লগ (/dashboard/orders/call-log)
export const CallLogPage: React.FC = () => {
  const { orders } = useStoreData();
  const logs = useMemo(() => {
    const items: {
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      outcome: string;
      agentName: string;
      note: string;
      timestamp: string;
    }[] = [];
    orders.forEach((o) => {
      (o.callHistory || []).forEach((ch) => {
        items.push({
          orderNumber: o.orderNumber,
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          outcome: ch.outcome,
          agentName: ch.agentName || 'এজেন্ট',
          note: ch.note || '',
          timestamp: ch.timestamp,
        });
      });
    });
    return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [orders]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">কল লগ</h2>
        <p className="text-xs text-slate-500 mt-0.5">কনফার্মেশন ডেস্ক ও অটো কল থেকে করা সব কলের তালিকা</p>
      </div>
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">অর্ডার</th>
              <th className="py-3 px-3 font-semibold">কাস্টমার</th>
              <th className="py-3 px-3 font-semibold">ফলাফল</th>
              <th className="py-3 px-3 font-semibold">এজেন্ট</th>
              <th className="py-3 px-4 font-semibold">সময়</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-400">
                  <PhoneIncoming className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  এখনো কোনো কল লগ তৈরি হয়নি
                </td>
              </tr>
            ) : (
              logs.map((l, i) => (
                <tr key={i}>
                  <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{l.orderNumber}</td>
                  <td className="py-3 px-3">
                    <p className="font-semibold">{l.customerName}</p>
                    <p className="font-mono-num text-slate-400">{l.customerPhone}</p>
                  </td>
                  <td className="py-3 px-3 font-semibold">{l.outcome}</td>
                  <td className="py-3 px-3">{l.agentName}</td>
                  <td className="py-3 px-4 font-mono-num text-slate-500">{formatDateBD(l.timestamp)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 4. কলের রিপোর্ট (/dashboard/orders/call-report)
export const CallReportPage: React.FC = () => {
  const { orders } = useStoreData();
  const summary = useMemo(() => {
    let total = 0;
    let confirmed = 0;
    let noAnswer = 0;
    let callLater = 0;
    let cancelled = 0;
    orders.forEach((o) => {
      (o.callHistory || []).forEach((ch) => {
        total++;
        if (ch.outcome === 'confirmed') confirmed++;
        else if (ch.outcome === 'no_answer') noAnswer++;
        else if (ch.outcome === 'call_later') callLater++;
        else if (ch.outcome === 'cancelled') cancelled++;
      });
    });
    return { total, confirmed, noAnswer, callLater, cancelled };
  }, [orders]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">কলের রিপোর্ট</h2>
        <p className="text-xs text-slate-500 mt-0.5">কল রিসিভ, কনফার্মেশন এবং ক্যানসেল অনুপাত</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ['মোট কল', summary.total, 'text-[#172033]'],
          ['কনফার্ম', summary.confirmed, 'text-[#07865F]'],
          ['ফোন ধরেনি', summary.noAnswer, 'text-amber-600'],
          ['পরে কল', summary.callLater, 'text-sky-600'],
          ['ক্যানসেল', summary.cancelled, 'text-red-600'],
        ].map(([lbl, val, cls]) => (
          <div key={String(lbl)} className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-slate-500">{lbl}</p>
            <p className={`text-2xl font-bold font-mono-num mt-1 ${cls}`}>{val}</p>
          </div>
        ))}
      </div>
      {summary.total === 0 && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-xs text-slate-400">
          <BarChart3 className="w-8 h-8 mx-auto mb-2 opacity-40" />
          কনফার্মেশন ডেস্ক থেকে কল করলে এখানে গ্রাফ ও রিপোর্ট দেখা যাবে
        </div>
      )}
    </div>
  );
};

// 5. অর্ডার সুরক্ষা (/dashboard/orders/protection)
export const OrderProtectionPage: React.FC = () => {
  const { orders } = useStoreData();
  const riskyOrders = orders.filter((o) => o.riskLevel === 'High Risk' || (o.fraudScore || 0) >= 45);
  const mediumOrders = orders.filter((o) => o.riskLevel === 'Medium Risk');

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">অর্ডার সুরক্ষা (Fraud Shield)</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          রিটার্ন হিস্ট্রি ও ফোন নম্বরের প্যাটার্ন দেখে স্বয়ংক্রিয়ভাবে ঝুঁকিপূর্ণ অর্ডার চিহ্নিত করুন
        </p>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">উচ্চ ঝুঁকিপূর্ণ অর্ডার</p>
          <p className="text-2xl font-bold font-mono-num text-red-600 mt-1">{riskyOrders.length}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">মাঝারি ঝুঁকি</p>
          <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">{mediumOrders.length}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">নিরাপদ অর্ডার</p>
          <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">
            {orders.length - riskyOrders.length - mediumOrders.length}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E5E7EB] text-sm font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#07865F]" /> ঝুঁকিপূর্ণ হিসেবে চিহ্নিত অর্ডার
        </div>
        <div className="divide-y divide-[#E5E7EB] text-xs">
          {riskyOrders.length === 0 ? (
            <p className="py-10 text-center text-slate-400">বর্তমানে কোনো উচ্চ ঝুঁকিপূর্ণ অর্ডার নেই</p>
          ) : (
            riskyOrders.map((o) => (
              <div key={o.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-bold">
                    <span className="font-mono-num text-[#07865F]">{o.orderNumber}</span> · {o.customerName}
                  </p>
                  <p className="text-slate-500 font-mono-num">{o.customerPhone} · {o.district}</p>
                </div>
                <div className="text-right">
                  <span className="px-2 py-0.5 bg-red-50 text-red-700 font-bold rounded font-mono-num">
                    ঝুঁকি {o.fraudScore || 50}%
                  </span>
                  <p className="font-mono-num font-bold mt-1">{formatBDT(o.totalAmount)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// 6. আমার ফ্রড রিপোর্ট (/dashboard/orders/fraud-report)
interface FraudEntry {
  id: string;
  phone: string;
  customerName: string;
  reason: string;
  createdAt?: { toDate: () => Date };
}

export const FraudReportPage: React.FC = () => {
  const { activeStore } = useAuth();
  const { showToast } = useToast();
  const [reports, setReports] = useState<FraudEntry[]>([]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!activeStore?.id) return;
    return onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'fraud_reports'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setReports(snap.docs.map((d) => d.data() as FraudEntry))
    );
  }, [activeStore?.id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !phone.trim() || !reason.trim()) return;
    const id = createSafeId('frd');
    await setDoc(doc(db, 'stores', activeStore.id, 'fraud_reports', id), {
      id,
      storeId: activeStore.id,
      phone: normalizeBDPhone(phone),
      customerName: name.trim() || 'অজানা কাস্টমার',
      reason: reason.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setPhone('');
    setName('');
    setReason('');
    showToast('ফ্রড রিপোর্ট যুক্ত হয়েছে', 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">আমার ফ্রড রিপোর্ট তালিকা</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          পার্সেল রিসিভ না করা বা ভুয়া কাস্টমারদের নম্বর আপনার নিজস্ব ব্লকলিস্টে সংরক্ষণ করুন
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs h-fit">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-600" /> নতুন ফ্রড নম্বর যোগ
          </h3>
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="মোবাইল নম্বর (01XXXXXXXXX) *"
            className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="কাস্টমারের নাম"
            className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
          />
          <textarea
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="রিপোর্টের কারণ (যেমন: রাইডারের ফোন ধরেনি / ভুয়া ঠিকানা)"
            className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
          />
          <button type="submit" className="w-full py-2 bg-red-600 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" /> রিপোর্ট যোগ করুন
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="divide-y divide-[#E5E7EB] text-xs">
            {reports.length === 0 ? (
              <p className="py-12 text-center text-slate-400">আপনার দোকানে কোনো ফ্রড রিপোর্ট সংরক্ষিত নেই</p>
            ) : (
              reports.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-red-700 font-mono-num">
                      {r.phone} <span className="text-[#172033] font-sans ml-1">({r.customerName})</span>
                    </p>
                    <p className="text-slate-600 mt-0.5">{r.reason}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{formatDateBD(r.createdAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'fraud_reports', r.id))}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
