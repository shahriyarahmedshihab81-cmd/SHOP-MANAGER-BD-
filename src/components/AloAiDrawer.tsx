import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  X,
  Send,
  CheckCircle2,
  ArrowRight,
  History,
  Package,
  MapPin,
  Users,
  XCircle,
  Boxes,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStoreData } from '../contexts/StoreDataContext';
import { useToast } from '../contexts/ToastContext';
import { useNavigate } from 'react-router-dom';

interface AloAiDrawerProps {
  open: boolean;
  onClose: () => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  suggestedAction?: {
    type: string;
    title: string;
    description: string;
    previewText?: string;
  };
}

const PROMPT_CHIPS = [
  {
    label: 'পেন্ডিং অর্ডার',
    query: 'পেন্ডিং অর্ডার কয়টি এবং এখন কী করণীয়?',
    icon: Package,
  },
  {
    label: 'ফেরতের এলাকা',
    query: 'কোন জেলা বা এলাকায় সবচেয়ে বেশি পার্সেল রিটার্ন হচ্ছে?',
    icon: MapPin,
  },
  {
    label: 'সেরা কাস্টমার',
    query: 'আমার দোকানের সেরা কাস্টমার কে এবং মোট কত টাকার অর্ডার দিয়েছেন?',
    icon: Users,
  },
  {
    label: 'বেশি ক্যানসেল',
    query: 'কোন প্রোডাক্ট বা এলাকায় বেশি ক্যানসেল হচ্ছে?',
    icon: XCircle,
  },
  {
    label: 'কম স্টক',
    query: 'কম স্টক প্রোডাক্ট কোনগুলো? দ্রুত রিস্টক করা দরকার কী কী?',
    icon: Boxes,
  },
  {
    label: 'ধন্যবাদ এসএমএস',
    query: 'সেরা কাস্টমারদের ধন্যবাদ জানিয়ে একটি সুন্দর বাংলা SMS ড্রাফট তৈরি করে দাও।',
    icon: MessageSquare,
  },
];

export const AloAiDrawer: React.FC<AloAiDrawerProps> = ({ open, onClose }) => {
  const { activeStore } = useAuth();
  const { orders, products, customers, parcels, transactions, logAudit } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const navigate = useNavigate();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  const metricsSummary = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const totalSales = orders
      .filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned')
      .reduce((s, o) => s + o.totalAmount, 0);
    const pendingCount = orders.filter((o) => o.status === 'Pending').length;
    const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
    const returnedCount = orders.filter((o) => o.status === 'Returned').length;
    const cancelledCount = orders.filter((o) => o.status === 'Cancelled').length;
    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const courierReceivable = parcels
      .filter((p) => p.reconciliationStatus === 'pending' || p.reconciliationStatus === 'short')
      .reduce((s, p) => s + Math.max(0, p.expectedCod - p.receivedCod), 0);

    const lowStock = products
      .filter((p) => p.stockQty <= (p.lowStockAlert || 5))
      .map((p) => ({ name: p.name, stock: p.stockQty }));

    const topCustomer = [...customers].sort((a, b) => (b.totalOrders || 0) - (a.totalOrders || 0))[0];

    const productSalesMap: Record<string, { name: string; qty: number; returned: number }> = {};
    const returnAreas: Record<string, number> = {};
    orders.forEach((o) => {
      if (o.status === 'Returned') {
        const area = o.district || 'অজানা';
        returnAreas[area] = (returnAreas[area] || 0) + 1;
      }
      (o.items || []).forEach((item) => {
        if (!productSalesMap[item.name]) {
          productSalesMap[item.name] = { name: item.name, qty: 0, returned: 0 };
        }
        productSalesMap[item.name].qty += item.quantity;
        if (o.status === 'Returned') {
          productSalesMap[item.name].returned += item.quantity;
        }
      });
    });

    const topProducts = Object.values(productSalesMap).sort((a, b) => b.qty - a.qty).slice(0, 5);
    const topReturned = Object.values(productSalesMap).sort((a, b) => b.returned - a.returned).slice(0, 3);

    return {
      date: todayStr,
      totalOrders: orders.length,
      pendingOrders: pendingCount,
      deliveredOrders: deliveredCount,
      returnedOrders: returnedCount,
      cancelledOrders: cancelledCount,
      totalSalesBDT: totalSales,
      totalExpensesBDT: totalExpenses,
      courierReceivableBDT: courierReceivable,
      lowStockProducts: lowStock,
      topReturnAreas: returnAreas,
      topCustomer: topCustomer
        ? {
            name: topCustomer.name,
            phone: topCustomer.phone,
            orders: topCustomer.totalOrders,
            spent: topCustomer.totalSpent,
          }
        : null,
      topProducts,
      topReturnedProducts: topReturned,
    };
  }, [orders, products, customers, parcels, transactions]);

  const askAlo = async (question: string, displayLabel?: string) => {
    if (!question.trim() || loading) return;
    const shownText = displayLabel || question.trim();
    const nextHistory = [...messages, { role: 'user' as const, text: shownText }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: question.trim(),
          storeName: activeStore?.name || 'আমার দোকান',
          metricsSummary,
          history: messages.slice(-6),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.error || 'দুঃখিত, এই মুহূর্তে উত্তর দেওয়া সম্ভব হচ্ছে না।' },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.answer,
            suggestedAction: data.suggestedAction,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'সার্ভারের সাথে সংযোগ করতে সময় বেশি লেগেছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
        },
      ]);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  const executeSuggestedAction = async (action: NonNullable<ChatMsg['suggestedAction']>) => {
    const confirmed = await confirmAction({
      title: action.title || 'AI অ্যাকশন নিশ্চিত করুন',
      message: `${action.description}${action.previewText ? `\n\nবার্তা: "${action.previewText}"` : ''}`,
      confirmLabel: 'হ্যাঁ, সম্পন্ন করুন',
    });
    if (!confirmed) return;

    await logAudit('alo_ai.action_executed', action.type, action.title);
    if (action.type === 'filter_pending_orders') {
      onClose();
      navigate('/dashboard/orders?status=Pending');
      showToast('পেন্ডিং অর্ডার তালিকা খোলা হয়েছে।', 'success');
    } else if (action.type === 'create_business_report') {
      onClose();
      navigate('/dashboard/reports');
      showToast('বিজনেস রিপোর্ট পেজ খোলা হয়েছে।', 'success');
    } else if (action.type === 'restock_alert') {
      onClose();
      navigate('/dashboard/products?tab=low_stock');
      showToast('কম স্টক তালিকা খোলা হয়েছে।', 'success');
    } else {
      showToast('অ্যাকশন রেকর্ড করা হয়েছে (Demo SMS Queue)।', 'success', action.previewText);
    }
  };

  if (!open) return null;

  const aiCredits = activeStore?.aiCredits ?? 19480;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-[400px] bg-white h-full border-l border-[#E5E7EB] flex flex-col shadow-2xl">
        {/* Header (matches image_56d62621.png) */}
        <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-100 text-[#07865F] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#172033]">আলো AI</h3>
              <p className="text-xs text-slate-500">
                <span className="font-mono-num font-semibold text-[#172033]">{aiCredits.toLocaleString()}</span> ক্রেডিট বাকি
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                title="নতুন কথোপকথন"
              >
                <History className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
          <button
            type="button"
            disabled={loading}
            onClick={() =>
              askAlo(
                'আজকের ব্যবসার সম্পূর্ণ স্ট্যাটাস, বিক্রি, লাভ, পেন্ডিং অর্ডার এবং কুরিয়ার পাওনা সংক্ষেপে বলো।',
                'আজকের স্ট্যাটাস এক ক্লিকে'
              )
            }
            className="w-full bg-sky-50/40 border border-sky-200 hover:border-[#07865F] rounded-xl px-4 py-3 flex items-center justify-between text-sm font-bold text-[#172033] transition-colors disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-sky-100/70 text-[#07865F] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              আজকের স্ট্যাটাস এক ক্লিকে
            </span>
            <ArrowRight className="w-4 h-4 text-[#07865F]" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            {PROMPT_CHIPS.map((chip) => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.label}
                  type="button"
                  disabled={loading}
                  onClick={() => askAlo(chip.query, chip.label)}
                  className="text-left text-xs font-medium bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg px-3 py-2.5 text-slate-700 transition-colors flex items-center gap-2 disabled:opacity-60"
                >
                  <Icon className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                  <span className="truncate">{chip.label}</span>
                </button>
              );
            })}
          </div>

          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#07865F] text-white'
                    : 'bg-[#F8FAFC] border border-[#E5E7EB] text-[#172033]'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>
                {m.suggestedAction && m.suggestedAction.type !== 'none' && (
                  <div className="mt-2.5 pt-2 border-t border-[#E5E7EB] space-y-1.5">
                    <p className="text-[11px] font-bold text-[#07865F]">{m.suggestedAction.title}</p>
                    <p className="text-[11px] text-slate-600">{m.suggestedAction.description}</p>
                    <button
                      type="button"
                      onClick={() => executeSuggestedAction(m.suggestedAction!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#07865F] text-white text-[11px] font-semibold rounded-lg"
                    >
                      <CheckCircle2 className="w-3 h-3" /> নিশ্চিত করে চালান
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl px-3.5 py-2.5 text-xs text-slate-500 max-w-[78%] animate-pulse">
              আলো AI হিসাব বিশ্লেষণ করছে...
            </div>
          )}
        </div>

        {/* Input (matches image_56d62621.png) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAlo(input);
          }}
          className="p-3 border-t border-[#E5E7EB] bg-white"
        >
          <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="যা জানতে চান বা করাতে চান, লিখুন..."
              className="flex-1 px-3 py-2 border-2 border-[#07865F] rounded-lg text-xs focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white rounded-lg disabled:opacity-50"
              aria-label="পাঠান"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1.5">
            AI ভুল করতে পারে। বড় সিদ্ধান্তের আগে রিপোর্ট দেখে নিন।
          </p>
        </form>
      </div>
    </div>
  );
};
