import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Send,
  Sparkles,
  ShoppingCart,
  CheckCircle2,
  Info,
  Plus,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { Conversation, InboxMessage } from '../../types';
import { createSafeId } from '../../lib/formatters';

const QUICK_REPLIES = [
  'আসসালামু আলাইকুম! আপনার অর্ডারটি কনফার্ম করার জন্য নাম, মোবাইল নম্বর এবং সম্পূর্ণ ঠিকানা দিন।',
  'ঢাকার ভেতরে ডেলিভারি চার্জ ৬০ টাকা এবং ঢাকার বাইরে ১২০ টাকা। ২৪-৭২ ঘণ্টার মধ্যে হাতে পাবেন।',
  'জি ভাই/আপু, এই প্রোডাক্টটি স্টকে আছে! ক্যাশ অন ডেলিভারিতে অর্ডার করতে পারবেন।',
];

export const InboxPage: React.FC = () => {
  const { activeStore, currentMember } = useAuth();
  const { conversations } = useStoreData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [channelFilter, setChannelFilter] = useState<'all' | Conversation['channel']>('all');
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [ncName, setNcName] = useState('');
  const [ncPhone, setNcPhone] = useState('');
  const [ncChannel, setNcChannel] = useState<Conversation['channel']>('messenger');
  const [ncMsg, setNcMsg] = useState('');

  const filtered = useMemo(() => {
    return conversations.filter((c) => channelFilter === 'all' || c.channel === channelFilter);
  }, [conversations, channelFilter]);

  useEffect(() => {
    if (!selectedConv && filtered.length > 0) {
      setSelectedConv(filtered[0]);
    }
  }, [filtered, selectedConv]);

  useEffect(() => {
    if (!activeStore?.id || !selectedConv?.id) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'stores', activeStore.id, 'conversations', selectedConv.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setMessages(snap.docs.map((d) => d.data() as InboxMessage)),
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `stores/${activeStore.id}/conversations/${selectedConv.id}/messages`
        )
    );
    return unsub;
  }, [activeStore?.id, selectedConv?.id]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !selectedConv || !replyText.trim()) return;
    const msgId = createSafeId('msg');
    const text = replyText.trim();
    setReplyText('');
    await setDoc(doc(db, 'stores', activeStore.id, 'conversations', selectedConv.id, 'messages', msgId), {
      id: msgId,
      storeId: activeStore.id,
      sender: 'agent',
      senderName: currentMember?.name || 'সাপোর্ট এজেন্ট',
      text,
      timestampLabel: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'stores', activeStore.id, 'conversations', selectedConv.id), {
      lastMessage: text,
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
  };

  const handleAiSuggest = async () => {
    const lastCustomerMsg =
      [...messages].reverse().find((m) => m.sender === 'customer')?.text ||
      selectedConv?.lastMessage ||
      'দাম কত এবং কবে ডেলিভারি পাব?';
    setAiLoading(true);
    try {
      const resp = await fetch('/api/ai/reply-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerMessage: lastCustomerMsg,
          customerName: selectedConv?.customerName,
          storeName: activeStore?.name,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI উত্তর আনা যায়নি');
      setReplyText(data.suggestion || '');
      showToast('AI উত্তর তৈরি করেছে', 'success');
    } catch (err) {
      showToast('AI উত্তর তৈরি করা যায়নি', 'error', err instanceof Error ? err.message : '');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !ncName.trim() || !ncMsg.trim()) return;
    const convId = createSafeId('conv');
    const msgId = createSafeId('msg');
    const conv: Conversation = {
      id: convId,
      storeId: activeStore.id,
      channel: ncChannel,
      customerName: ncName.trim(),
      customerPhone: ncPhone.trim(),
      lastMessage: ncMsg.trim(),
      unreadCount: 1,
      status: 'open',
    };
    await setDoc(doc(db, 'stores', activeStore.id, 'conversations', convId), {
      ...conv,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'stores', activeStore.id, 'conversations', convId, 'messages', msgId), {
      id: msgId,
      storeId: activeStore.id,
      sender: 'customer',
      senderName: ncName.trim(),
      text: ncMsg.trim(),
      timestampLabel: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSelectedConv(conv);
    setNewChatOpen(false);
    setNcName('');
    setNcPhone('');
    setNcMsg('');
    showToast('নতুন কনভার্সেশন যুক্ত হয়েছে', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">ইউনিফায়েড ইনবক্স</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Messenger, WhatsApp, Instagram ও ওয়েবসাইট চ্যাট থেকে ১-ক্লিকে অর্ডার তৈরি করুন
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
        >
          <Plus className="w-4 h-4" /> নতুন চ্যাট যোগ (সিমুলেশন)
        </button>
      </div>

      {/* Transparent API Permission Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <p>
          <strong>চ্যানেল সিঙ্ক নোট:</strong> বাস্তব ফেসবুক Messenger বা WhatsApp Business API সিঙ্ক করার জন্য অফিশিয়াল Meta Graph API অনুমোদন ও পেজ টোকেন প্রয়োজন। বর্তমানে এখানে ইনবক্স ও AI উত্তর সাপোর্ট সরাসরি কাজ করছে।
        </p>
      </div>

      {/* Main Split View */}
      <div className="grid lg:grid-cols-12 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden min-h-[540px]">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 border-r border-[#E5E7EB] flex flex-col">
          <div className="p-2.5 border-b border-[#E5E7EB] flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'সব'],
                ['messenger', 'Messenger'],
                ['whatsapp', 'WhatsApp'],
                ['instagram', 'Instagram'],
                ['web', 'Web'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setChannelFilter(k)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                  channelFilter === k ? 'bg-[#07865F] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#E5E7EB] overflow-y-auto flex-1">
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">কোনো মেসেজ নেই</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedConv(c)}
                  className={`w-full p-3 text-left hover:bg-slate-50 transition-colors ${
                    selectedConv?.id === c.id ? 'bg-emerald-50/60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#172033]">{c.customerName}</span>
                    <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {c.channel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-1">{c.lastMessage}</p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Active Thread */}
        <div className="lg:col-span-8 flex flex-col">
          {!selectedConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs p-8">
              <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
              কথোপকথন দেখতে বাম দিক থেকে একটি চ্যাট নির্বাচন করুন
            </div>
          ) : (
            <>
              <div className="p-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172033]">{selectedConv.customerName}</h3>
                  <p className="text-[11px] text-slate-500 font-mono-num">
                    {selectedConv.customerPhone || 'ফোন নম্বর নেই'} · {selectedConv.channel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/dashboard/orders/new?name=${encodeURIComponent(selectedConv.customerName)}&phone=${encodeURIComponent(
                          selectedConv.customerPhone || ''
                        )}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" /> অর্ডার তৈরি করুন
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!activeStore) return;
                      await updateDoc(doc(db, 'stores', activeStore.id, 'conversations', selectedConv.id), {
                        status: selectedConv.status === 'resolved' ? 'open' : 'resolved',
                        updatedAt: serverTimestamp(),
                      });
                      showToast('চ্যাট স্ট্যাটাস আপডেট হয়েছে', 'info');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#07865F]" />
                    {selectedConv.status === 'resolved' ? 'পুনরায় খুলুন' : 'সমাধান হয়েছে'}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-[#F8FAFC] max-h-[340px]">
                {messages.length === 0 ? (
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 text-xs max-w-md">
                    <p className="font-semibold text-[#172033]">{selectedConv.customerName}</p>
                    <p className="mt-1 text-slate-700">{selectedConv.lastMessage}</p>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.sender === 'agent' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-md rounded-xl px-3.5 py-2.5 text-xs ${
                          m.sender === 'agent'
                            ? 'bg-[#07865F] text-white'
                            : 'bg-white border border-[#E5E7EB] text-[#172033]'
                        }`}
                      >
                        <p>{m.text}</p>
                        <p
                          className={`text-[10px] mt-1 ${
                            m.sender === 'agent' ? 'text-emerald-100' : 'text-slate-400'
                          }`}
                        >
                          {m.senderName} · {m.timestampLabel}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Quick Replies & Composer */}
              <div className="p-3 border-t border-[#E5E7EB] space-y-2 bg-white">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAiSuggest}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-[#07865F] border border-emerald-200 rounded-md text-[11px] font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> {aiLoading ? 'AI লিখছে...' : 'AI উত্তর তৈরি'}
                  </button>
                  {QUICK_REPLIES.map((qr, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setReplyText(qr)}
                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] text-slate-700 truncate max-w-[200px]"
                    >
                      দ্রুত উত্তর {i + 1}
                    </button>
                  ))}
                </div>
                <form onSubmit={handleSendReply} className="flex gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="উত্তর লিখুন..."
                    className="flex-1 px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> পাঠান
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      {/* New Chat Simulation Modal */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন কাস্টমার মেসেজ যোগ করুন</h3>
              <button type="button" onClick={() => setNewChatOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateConversation} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">চ্যানেল</label>
                <select
                  value={ncChannel}
                  onChange={(e) => setNcChannel(e.target.value as Conversation['channel'])}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="messenger">Facebook Messenger</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                  <option value="web">Website Chat</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">কাস্টমারের নাম *</label>
                <input
                  required
                  value={ncName}
                  onChange={(e) => setNcName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">ফোন নম্বর</label>
                <input
                  value={ncPhone}
                  onChange={(e) => setNcPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">কাস্টমারের মেসেজ *</label>
                <textarea
                  required
                  rows={3}
                  value={ncMsg}
                  onChange={(e) => setNcMsg(e.target.value)}
                  placeholder="ভাই জামদানি শাড়িটার দাম কত?"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewChatOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg"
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
    </div>
  );
};
