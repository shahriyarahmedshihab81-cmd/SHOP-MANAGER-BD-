import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpDown,
  Box,
  CheckCircle2,
  Edit3,
  Package,
  ShoppingCart,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatBDT, formatDateBD } from '../../lib/formatters';
import { InventoryTransaction } from '../../types';

export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentMember } = useAuth();
  const { products, orders, inventoryLogs, adjustProductStock, deleteProduct } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const canViewFinancials = currentMember?.canViewFinancials ?? true;
  const product = products.find((p) => p.id === id);

  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [stockType, setStockType] = useState<InventoryTransaction['type']>('stock_in');
  const [stockQtyDelta, setStockQtyDelta] = useState('10');
  const [stockNote, setStockNote] = useState('');

  const analytics = useMemo(() => {
    if (!product) {
      return {
        relatedOrders: [],
        soldUnits: 0,
        deliveredUnits: 0,
        pendingShipment: 0,
        withCourier: 0,
        returning: 0,
        totalRevenue: 0,
        totalProfit: 0,
        dailySeries: [] as Array<{ day: string; units: number }>,
        channelBreakdown: [] as Array<{ source: string; count: number }>,
      };
    }

    const relatedOrders = orders.filter((o) =>
      (o.items || []).some((item) => item.productId === product.id || item.name === product.name)
    );

    let soldUnits = 0;
    let deliveredUnits = 0;
    let pendingShipment = 0;
    let withCourier = 0;
    let returning = 0;
    let totalRevenue = 0;
    let totalProfit = 0;

    const sourceMap: Record<string, number> = {};
    const dayMap: Record<string, number> = {};

    relatedOrders.forEach((o) => {
      const qty = (o.items || [])
        .filter((i) => i.productId === product.id || i.name === product.name)
        .reduce((s, i) => s + i.quantity, 0);
      const rev = (o.items || [])
        .filter((i) => i.productId === product.id || i.name === product.name)
        .reduce((s, i) => s + i.total, 0);

      if (o.status !== 'Cancelled') {
        soldUnits += qty;
        totalRevenue += rev;
        totalProfit += qty * Math.max(0, product.sellingPrice - product.purchasePrice);
      }
      if (o.status === 'Delivered') deliveredUnits += qty;
      if (['Pending', 'Confirmed', 'Processing', 'Ready to Ship', 'Packed'].includes(o.status)) {
        pendingShipment += qty;
      }
      if (['Booked', 'Picked Up', 'In Transit'].includes(o.status)) withCourier += qty;
      if (o.status === 'Returned') returning += qty;

      const src = o.source || 'facebook';
      sourceMap[src] = (sourceMap[src] || 0) + qty;

      const d = formatDateBD(o.createdAt);
      dayMap[d] = (dayMap[d] || 0) + qty;
    });

    const dailySeries = Object.entries(dayMap)
      .slice(0, 10)
      .map(([day, units]) => ({ day, units }));

    const channelBreakdown = Object.entries(sourceMap).map(([source, count]) => ({ source, count }));

    return {
      relatedOrders,
      soldUnits,
      deliveredUnits,
      pendingShipment,
      withCourier,
      returning,
      totalRevenue,
      totalProfit,
      dailySeries,
      channelBreakdown,
    };
  }, [orders, product]);

  const productLogs = useMemo(
    () => inventoryLogs.filter((l) => l.productId === product?.id).slice(0, 8),
    [inventoryLogs, product?.id]
  );

  if (!product) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-3">
        <Package className="w-10 h-10 text-slate-300 mx-auto" />
        <p className="text-sm font-bold text-[#172033]">প্রোডাক্ট পাওয়া যায়নি</p>
        <Link
          to="/dashboard/products"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> সব প্রোডাক্টে ফিরে যান
        </Link>
      </div>
    );
  }

  const unitProfit = product.sellingPrice - product.purchasePrice;
  const marginPercent =
    product.sellingPrice > 0 ? Math.round((unitProfit / product.sellingPrice) * 100) : 0;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.round(Number(stockQtyDelta) || 0);
    if (qty <= 0) return;
    const delta = stockType === 'stock_out' ? -qty : qty;
    await adjustProductStock(product, delta, stockType, stockNote.trim() || 'স্টক সমন্বয়');
    setStockModalOpen(false);
    setStockNote('');
    showToast('স্টক আপডেট হয়েছে।', 'success');
  };

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: 'প্রোডাক্ট মুছে ফেলবেন?',
      message: `"${product.name}" স্থায়ীভাবে ডিলিট করা হবে।`,
      confirmLabel: 'ডিলিট করুন',
      danger: true,
    });
    if (!ok) return;
    await deleteProduct(product.id);
    showToast('প্রোডাক্ট ডিলিট করা হয়েছে।', 'info');
    navigate('/dashboard/products');
  };

  const sourceLabels: Record<string, string> = {
    facebook: 'ফেসবুক',
    website: 'ওয়েবসাইট',
    messenger: 'মেসেঞ্জার',
    whatsapp: 'হোয়াটসঅ্যাপ',
    phone: 'ফোন',
    pos: 'POS দোকান',
    daraz: 'দারাজ',
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/dashboard/products"
            className="p-2 bg-white border border-[#E5E7EB] rounded-lg text-slate-600 hover:border-[#07865F]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              className="w-12 h-12 rounded-xl object-cover border border-[#E5E7EB]"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#07865F] flex items-center justify-center font-bold text-lg">
              {product.name.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-[#172033] truncate">{product.name}</h1>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#07865F] text-[11px] font-semibold">
                {product.status === 'inactive' ? 'ইনঅ্যাক্টিভ' : 'অ্যাক্টিভ'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              SKU: {product.sku} · {product.category} {product.brand ? `· ${product.brand}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStockModalOpen(true)}
            className="px-3 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#07865F]" /> স্টক ঠিক করুন
          </button>
          <button
            type="button"
            onClick={() => navigate(`/dashboard/products?edit=${product.id}`)}
            className="px-3 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5" /> এডিট করুন
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-3 py-2 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> ডিলিট
          </button>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">বিক্রির জন্য আছে</p>
          <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">
            {product.stockQty} {product.unit || 'পিস'}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">বিক্রি হয়েছে</p>
          <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">
            {analytics.soldUnits} {product.unit || 'পিস'}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">মোট সম্ভাব্য লাভ</p>
          <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">
            {canViewFinancials ? formatBDT(analytics.totalProfit) : 'গোপন'}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">ডেলিভারি হয়েছে</p>
          <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">
            {analytics.deliveredUnits} {product.unit || 'পিস'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Left 2 cols */}
        <div className="lg:col-span-2 space-y-5">
          {/* Stock Pipeline Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Box className="w-4 h-4 text-[#07865F]" /> স্টক অবস্থা
              </h3>
              <button
                type="button"
                onClick={() => setStockModalOpen(true)}
                className="text-xs font-semibold text-[#07865F] hover:underline"
              >
                স্টক ঠিক করুন
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              {[
                ['পাঠানো বাকি', analytics.pendingShipment, 'bg-amber-50 text-amber-700'],
                ['কুরিয়ারের কাছে', analytics.withCourier, 'bg-blue-50 text-blue-700'],
                ['ফেরত আসছে', analytics.returning, 'bg-rose-50 text-rose-700'],
                ['নষ্ট', 0, 'bg-slate-100 text-slate-600'],
                ['হারানো', 0, 'bg-slate-100 text-slate-600'],
              ].map(([label, val, cls]) => (
                <div key={String(label)} className={`p-3 rounded-xl ${cls}`}>
                  <p className="text-[11px] font-medium">{label}</p>
                  <p className="text-lg font-bold font-mono-num mt-1">{val}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Variations if present */}
          {product.hasVariations && product.variations && product.variations.length > 0 && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
              <h3 className="text-sm font-bold mb-3">ভ্যারিয়েশন তালিকা ({product.variations.length})</h3>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {product.variations.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 border border-[#E5E7EB] rounded-lg flex items-center justify-between"
                  >
                    <div>
                      <p className="font-semibold text-[#172033]">{v.label}</p>
                      <p className="text-[11px] text-slate-400 font-mono-num">{v.sku || product.sku}</p>
                    </div>
                    <div className="text-right font-mono-num">
                      <p className="font-bold text-[#07865F]">{formatBDT(v.sellingPrice)}</p>
                      <p className="text-[11px] text-slate-500">স্টক: {v.stockQty}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sales Trend */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-[#07865F]" /> দিন অনুযায়ী বিক্রি
            </h3>
            {analytics.dailySeries.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">এই প্রোডাক্টে এখনো অর্ডার আসেনি</p>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.dailySeries}>
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="units" fill="#07865F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Recent Orders */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#07865F]" /> সাম্প্রতিক অর্ডার
              </h3>
              <span className="text-xs text-slate-500 font-mono-num">
                মোট {analytics.relatedOrders.length}টি
              </span>
            </div>
            <div className="divide-y divide-[#E5E7EB] text-xs">
              {analytics.relatedOrders.length === 0 ? (
                <p className="text-slate-400 py-8 text-center">কোনো অর্ডার নেই</p>
              ) : (
                analytics.relatedOrders.slice(0, 6).map((o) => (
                  <div key={o.id} className="px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono-num font-bold text-[#07865F]">{o.orderNumber}</p>
                      <p className="text-slate-500">
                        {o.customerName} · {formatDateBD(o.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-num font-bold">{formatBDT(o.totalAmount)}</p>
                      <span className="text-[11px] text-slate-500">{o.status}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar Cards */}
        <div className="space-y-5">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">দাম ও লাভের হিসাব</h3>
            <div className="flex justify-between">
              <span className="text-slate-500">বিক্রয়মূল্য</span>
              <span className="font-mono-num font-bold text-[#172033]">
                {formatBDT(product.sellingPrice)}
              </span>
            </div>
            {canViewFinancials && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">ক্রয়মূল্য</span>
                  <span className="font-mono-num font-medium">{formatBDT(product.purchasePrice)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E5E7EB]">
                  <span className="font-semibold text-slate-700">প্রতি পিসে লাভ</span>
                  <span className="font-mono-num font-bold text-[#07865F]">
                    {formatBDT(unitProfit)} ({marginPercent}%)
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">স্টক চলাচল</h3>
            {productLogs.length === 0 ? (
              <p className="text-slate-400 text-center py-4">কোনো রেকর্ড নেই</p>
            ) : (
              <div className="space-y-2">
                {productLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-medium text-[#172033]">{l.note || l.type}</p>
                      <p className="text-[11px] text-slate-400">{formatDateBD(l.createdAt)}</p>
                    </div>
                    <span
                      className={`font-mono-num font-bold ${
                        l.quantityChange >= 0 ? 'text-[#07865F]' : 'text-red-600'
                      }`}
                    >
                      {l.quantityChange >= 0 ? `+${l.quantityChange}` : l.quantityChange}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">কোথায় বিক্রি হচ্ছে</h3>
            {analytics.channelBreakdown.length === 0 ? (
              <p className="text-slate-400 text-center py-4">তথ্য পাওয়া যায়নি</p>
            ) : (
              <div className="space-y-2">
                {analytics.channelBreakdown.map((ch) => (
                  <div key={ch.source} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#07865F]" />
                      {sourceLabels[ch.source] || ch.source}
                    </span>
                    <span className="font-mono-num font-bold">{ch.count} পিস</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stock Adjustment Modal */}
      {stockModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <h3 className="text-sm font-bold pb-3 border-b border-[#E5E7EB]">
              স্টক ঠিক করুন: {product.name}
            </h3>
            <form onSubmit={handleAdjust} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['stock_in', 'স্টক যোগ (+)'],
                    ['stock_out', 'নষ্ট / বাদ (-)'],
                    ['adjustment', 'সমন্বয় (+)'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStockType(k)}
                    className={`py-2 rounded-lg font-semibold border ${
                      stockType === k
                        ? 'bg-[#07865F] text-white border-[#07865F]'
                        : 'border-[#E5E7EB] text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div>
                <label className="block font-semibold mb-1">পরিমাণ</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={stockQtyDelta}
                  onChange={(e) => setStockQtyDelta(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">কারণ / নোট</label>
                <input
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="যেমন: নতুন লট ক্রয়"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockModalOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white rounded-lg font-semibold">
                  সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
