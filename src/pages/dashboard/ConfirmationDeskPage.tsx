import React, { useMemo, useState } from 'react';
import { Phone, Check, Clock, XCircle, ShieldAlert, ShieldCheck, Edit3 } from 'lucide-react';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { analyzeCustomerFraud, formatBDT } from '../../lib/formatters';
import { CallAttemptLog } from '../../types';

export const ConfirmationDeskPage: React.FC = () => {
  const { currentMember } = useAuth();
  const { orders, updateOrderStatus, updateOrderFields } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const [tab, setTab] = useState<'now' | 'waiting'>('now');
  const [selectedId, setSelectedId] = useState<string>('');
  const [noteInput, setNoteInput] = useState('');
  const [editingAddress, setEditingAddress] = useState(false);
  const [draftAddress, setDraftAddress] = useState('');

  const queue = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'Pending');
    if (tab === 'now') {
      return pending.filter((o) => (o.callAttempts || 0) < 2);
    }
    return pending.filter((o) => (o.callAttempts || 0) >= 2);
  }, [orders, tab]);

  const activeOrder = queue.find((o) => o.id === selectedId) || queue[0] || null;

  const fraud = useMemo(() => {
    if (!activeOrder) return null;
    return analyzeCustomerFraud(activeOrder.customerPhone, orders);
  }, [activeOrder, orders]);

  const advanceNext = (currentId: string) => {
    const remaining = queue.filter((o) => o.id !== currentId);
    setSelectedId(remaining[0]?.id || '');
    setNoteInput('');
    setEditingAddress(false);
  };

  const logCall = async (outcome: CallAttemptLog['outcome'], nextStatus?: 'Confirmed' | 'Cancelled') => {
    if (!activeOrder) return;
    if (nextStatus === 'Cancelled') {
      const ok = await confirmAction({
        title: 'অর্ডার ক্যানসেল করবেন?',
        message: `${activeOrder.orderNumber} (${activeOrder.customerName}) অর্ডারটি বাতিল করতে চান?`,
        confirmLabel: 'হ্যাঁ, ক্যানসেল করুন',
        danger: true,
      });
      if (!ok) return;
    }

    const newLog: CallAttemptLog = {
      timestamp: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
      outcome,
      note: noteInput.trim() || undefined,
      agentName: currentMember?.name || 'এজেন্ট',
    };

    const nextHistory = [...(activeOrder.callHistory || []), newLog];
    await updateOrderFields(activeOrder.id, {
      callAttempts: (activeOrder.callAttempts || 0) + 1,
      callHistory: nextHistory,
      notes: noteInput.trim() ? `${activeOrder.notes ? activeOrder.notes + ' · ' : ''}${noteInput.trim()}` : activeOrder.notes,
    });

    if (nextStatus === 'Confirmed') {
      await updateOrderStatus(activeOrder, 'Confirmed');
      showToast('অর্ডার কনফার্ম হয়েছে!', 'success', `${activeOrder.orderNumber} · কুরিয়ারে বুকিংয়ের জন্য তৈরি`);
      advanceNext(activeOrder.id);
    } else if (nextStatus === 'Cancelled') {
      await updateOrderStatus(activeOrder, 'Cancelled');
      showToast('অর্ডার ক্যানসেল করা হয়েছে।', 'info');
      advanceNext(activeOrder.id);
    } else {
      showToast(
        outcome === 'no_answer' ? 'কল লগ সেভ হয়েছে (ফোন ধরেনি)' : 'পরে কল তালিকায় রাখা হয়েছে',
        'info'
      );
      advanceNext(activeOrder.id);
    }
  };

  const saveAddressEdit = async () => {
    if (!activeOrder || !draftAddress.trim()) return;
    await updateOrderFields(activeOrder.id, { address: draftAddress.trim() });
    setEditingAddress(false);
    showToast('ঠিকানা আপডেট হয়েছে।', 'success');
  };

  const pendingNowCount = orders.filter((o) => o.status === 'Pending' && (o.callAttempts || 0) < 2).length;
  const waitingCount = orders.filter((o) => o.status === 'Pending' && (o.callAttempts || 0) >= 2).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Queue Panel */}
      <div className="lg:col-span-3 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5E7EB]">
          <h2 className="text-sm font-bold text-[#172033]">
            অর্ডার <span className="text-xs font-normal text-slate-400">({pendingNowCount + waitingCount})</span>
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('now')}
              className={`py-1.5 rounded-md font-semibold ${
                tab === 'now' ? 'bg-white text-[#172033] shadow-sm' : 'text-slate-500'
              }`}
            >
              এখন কল ({pendingNowCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('waiting')}
              className={`py-1.5 rounded-md font-semibold ${
                tab === 'waiting' ? 'bg-white text-[#172033] shadow-sm' : 'text-slate-500'
              }`}
            >
              অপেক্ষায় ({waitingCount})
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#E5E7EB] max-h-[540px] overflow-y-auto">
          {queue.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              এই মুহূর্তে কল করার মতো কোনো পেন্ডিং অর্ডার নেই!
            </div>
          ) : (
            queue.map((o) => {
              const isSelected = activeOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  className={`w-full p-3.5 text-left transition-colors ${
                    isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className={isSelected ? 'text-[#07865F]' : 'text-[#172033]'}>{o.customerName}</span>
                    <span className="font-mono-num">{formatBDT(o.totalAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                    <span>{o.orderNumber} · {o.district}</span>
                    <span>কল {(o.callAttempts || 0) + 1}/3</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Center Customer & Order Action Card */}
      <div className="lg:col-span-6 bg-white border border-[#E5E7EB] rounded-xl p-6">
        {!activeOrder ? (
          <div className="py-16 text-center text-sm text-slate-500">
            সকল পেন্ডিং অর্ডার সম্পন্ন হয়েছে। নতুন অর্ডার এলে এখানে দেখা যাবে।
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[#172033]">{activeOrder.customerName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono-num font-semibold text-[#07865F]">{activeOrder.orderNumber}</span>
                  {' · '}কল প্রচেষ্টা: {(activeOrder.callAttempts || 0) + 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftAddress(activeOrder.address);
                  setEditingAddress(!editingAddress);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:bg-slate-50"
              >
                <Edit3 className="w-3.5 h-3.5" /> ঠিকানা পরিবর্তন
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6]">
                <p className="text-[11px] text-slate-400">মোবাইল নম্বর</p>
                <a
                  href={`tel:${activeOrder.customerPhone}`}
                  className="mt-1 inline-flex items-center gap-2 font-mono-num font-bold text-sm text-[#07865F] hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" /> {activeOrder.customerPhone}
                </a>
              </div>
              <div className="p-3.5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6]">
                <p className="text-[11px] text-slate-400">ঠিকানা</p>
                {editingAddress ? (
                  <div className="mt-1 flex gap-1.5">
                    <input
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      className="flex-1 px-2 py-1 border border-[#E5E7EB] rounded text-xs"
                    />
                    <button
                      type="button"
                      onClick={saveAddressEdit}
                      className="px-2 py-1 bg-[#07865F] text-white text-xs rounded"
                    >
                      সেভ
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-[#172033]">
                    {activeOrder.address} {activeOrder.district ? `(${activeOrder.district})` : ''}
                  </p>
                )}
              </div>
            </div>

            {/* Product Breakdown */}
            <div className="border border-[#E5E7EB] rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-[#E5E7EB]">
                  <tr>
                    <th className="py-2.5 px-4 text-left">প্রোডাক্ট</th>
                    <th className="py-2.5 px-3 text-center">পরিমাণ</th>
                    <th className="py-2.5 px-3 text-right">দাম</th>
                    <th className="py-2.5 px-4 text-right">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {(activeOrder.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-4 font-medium">{it.name}</td>
                      <td className="py-2.5 px-3 text-center font-mono-num">{it.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatBDT(it.unitPrice)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatBDT(it.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bg-slate-50 px-4 py-3 border-t border-[#E5E7EB] space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>ডেলিভারি চার্জ</span>
                  <span className="font-mono-num">{formatBDT(activeOrder.deliveryCharge)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-[#172033]">
                  <span>হাতে নিতে হবে (COD)</span>
                  <span className="font-mono-num text-[#07865F]">
                    {formatBDT(activeOrder.totalAmount - (activeOrder.advancePaid || 0))}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="কলের নোট লিখুন (যেমন: বিকেলে ডেলিভারি চায়)..."
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => logCall('confirmed', 'Confirmed')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-bold rounded-lg"
              >
                <Check className="w-4 h-4" /> কনফার্ম করুন
              </button>
              <button
                type="button"
                onClick={() => logCall('no_answer')}
                className="px-4 py-2.5 bg-white border border-[#E5E7EB] hover:bg-slate-50 text-xs font-semibold rounded-lg"
              >
                ফোন ধরেনি
              </button>
              <button
                type="button"
                onClick={() => logCall('call_later')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#E5E7EB] hover:bg-slate-50 text-xs font-semibold rounded-lg"
              >
                <Clock className="w-3.5 h-3.5" /> পরে কল
              </button>
              <button
                type="button"
                onClick={() => logCall('cancelled', 'Cancelled')}
                className="inline-flex items-center gap-1 px-3 py-2.5 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-lg ml-auto"
              >
                <XCircle className="w-4 h-4" /> ক্যানসেল
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Fraud Check & Call History */}
      <div className="lg:col-span-3 space-y-5">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#172033]">ফ্রড চেক</h3>
          {!activeOrder || !fraud ? (
            <p className="text-xs text-slate-400 mt-3">অর্ডার নির্বাচন করুন</p>
          ) : (
            <div className="mt-3 space-y-3">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                  fraud.riskLevel === 'High Risk'
                    ? 'bg-red-50 text-red-700'
                    : fraud.riskLevel === 'Medium Risk'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-emerald-50 text-[#07865F]'
                }`}
              >
                {fraud.riskLevel === 'High Risk' ? <ShieldAlert className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                {fraud.riskLevel === 'High Risk'
                  ? `ঝুঁকি ${fraud.riskScore}%`
                  : fraud.riskLevel === 'Medium Risk'
                    ? `মাঝারি ঝুঁকি ${fraud.riskScore}%`
                    : `নিরাপদ (${fraud.successRate}%)`}
              </div>
              <p className="text-xs text-slate-600">
                নিজস্ব স্টোর ইতিহাস: {fraud.totalOrders}টি অর্ডার · {fraud.delivered}টি ডেলিভারি · {fraud.returned}টি রিটার্ন · {fraud.cancelled}টি ক্যানসেল
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                এই স্কোর আপনার নিজের স্টোরের পূর্বের ডেলিভারি ও রিটার্ন তথ্যের ওপর ভিত্তি করে তৈরি।
              </p>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#172033]">কলের হিস্ট্রি</h3>
          {!activeOrder || !(activeOrder.callHistory || []).length ? (
            <p className="text-xs text-slate-400 mt-3">এখনো কোনো কল লগ নেই</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {(activeOrder.callHistory || []).map((log, i) => (
                <div key={i} className="text-xs pb-2 border-b border-[#E5E7EB] last:border-0">
                  <p className="font-semibold text-[#172033]">
                    {log.outcome === 'confirmed' ? 'কনফার্ম' : log.outcome === 'no_answer' ? 'ফোন ধরেনি' : 'পরে কল'} · {log.timestamp}
                  </p>
                  {log.note && <p className="text-slate-500 mt-0.5">{log.note}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
