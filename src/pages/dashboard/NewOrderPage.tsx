import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Phone,
  MapPin,
  Search,
  Sparkles,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { BD_DISTRICTS, formatBDT, isValidBDPhone, normalizeBDPhone, analyzeCustomerFraud } from '../../lib/formatters';
import { OrderItem, OrderSource, PaymentMethod } from '../../types';

export const NewOrderPage: React.FC = () => {
  const { activeStore } = useAuth();
  const { products, orders, customers, members, createOrder } = useStoreData();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [altPhone, setAltPhone] = useState('');
  const [name, setName] = useState(searchParams.get('name') || '');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('ঢাকা');
  const [upazila, setUpazila] = useState('');
  const [source, setSource] = useState<OrderSource>('facebook');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [courierNote, setCourierNote] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [assignedAgent, setAssignedAgent] = useState('');

  // Optional Field Chip toggles
  const [showAltPhone, setShowAltPhone] = useState(false);
  const [showCourierNote, setShowCourierNote] = useState(false);
  const [showInternalNote, setShowInternalNote] = useState(false);
  const [showAgentSelect, setShowAgentSelect] = useState(false);
  const [isReseller, setIsReseller] = useState(false);
  const [isWholesale, setIsWholesale] = useState(false);

  // Inline AI Paste Box directly above Customer Phone
  const [aiOpen, setAiOpen] = useState(false);
  const [rawMsg, setRawMsg] = useState('');
  const [parsing, setParsing] = useState(false);

  // Catalog Filters
  const [productQuery, setProductQuery] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [brandFilter, setBrandFilter] = useState('All');
  const [cart, setCart] = useState<OrderItem[]>([]);

  // Right Billing Panel Pills
  const [zone, setZone] = useState<'dhaka' | 'suburb' | 'outside' | 'custom'>('dhaka');
  const [customDelivery, setCustomDelivery] = useState(60);
  const [discount, setDiscount] = useState(0);
  const [deliveryDiscount, setDeliveryDiscount] = useState(0);
  const [advancePaid, setAdvancePaid] = useState(0);
  const [advanceReceivedFlag, setAdvanceReceivedFlag] = useState(false);
  const [weightKg, setWeightKg] = useState(0.5);

  const [showDiscountInput, setShowDiscountInput] = useState(false);
  const [showDelDiscountInput, setShowDelDiscountInput] = useState(false);
  const [showAdvanceInput, setShowAdvanceInput] = useState(false);
  const [showWeightInput, setShowWeightInput] = useState(false);

  const [saving, setSaving] = useState(false);

  const deliveryCharge = useMemo(() => {
    if (zone === 'dhaka') return activeStore?.deliveryInsideDhaka ?? 60;
    if (zone === 'suburb') return activeStore?.deliverySuburbs ?? 100;
    if (zone === 'outside') return activeStore?.deliveryOutsideDhaka ?? 120;
    return customDelivery;
  }, [zone, customDelivery, activeStore]);

  const subtotal = useMemo(() => cart.reduce((s, it) => s + it.total, 0), [cart]);
  const effectiveDelivery = Math.max(0, deliveryCharge - deliveryDiscount);
  const totalAmount = Math.max(0, subtotal - discount + effectiveDelivery);
  const dueCod = Math.max(0, totalAmount - advancePaid);

  const fraudInfo = useMemo(() => {
    if (!phone || phone.length < 10) return null;
    return analyzeCustomerFraud(phone, orders);
  }, [phone, orders]);

  const handlePhoneBlur = () => {
    if (!phone.trim()) return;
    const norm = normalizeBDPhone(phone);
    const found = customers.find((c) => normalizeBDPhone(c.phone) === norm);
    if (found) {
      if (!name) setName(found.name);
      if (!address && found.address) setAddress(found.address);
      if (found.district) setDistrict(found.district);
      showToast('পূর্বের কাস্টমারের তথ্য পাওয়া গেছে', 'info', `${found.name} · ${found.totalOrders}টি আগের অর্ডার`);
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    products.forEach((p) => {
      map[p.category] = (map[p.category] || 0) + 1;
    });
    return Object.entries(map);
  }, [products]);

  const brandCounts = useMemo(() => {
    const map: Record<string, number> = {};
    products.forEach((p) => {
      if (p.brand) map[p.brand] = (map[p.brand] || 0) + 1;
    });
    return Object.entries(map);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (catFilter !== 'All' && p.category !== catFilter) return false;
        if (brandFilter !== 'All' && (p.brand || '') !== brandFilter) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 12);
  }, [products, productQuery, catFilter, brandFilter]);

  const addToCart = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setCart((prev) => {
      const existing = prev.find((it) => it.productId === prod.id);
      if (existing) {
        return prev.map((it) =>
          it.productId === prod.id
            ? { ...it, quantity: it.quantity + 1, total: (it.quantity + 1) * it.unitPrice }
            : it
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          variant: [prod.size, prod.color].filter(Boolean).join(' / '),
          quantity: 1,
          unitPrice: prod.sellingPrice,
          purchasePrice: prod.purchasePrice,
          total: prod.sellingPrice,
        },
      ];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.productId !== productId) return it;
          const q = it.quantity + delta;
          return q > 0 ? { ...it, quantity: q, total: q * it.unitPrice } : null;
        })
        .filter(Boolean) as OrderItem[]
    );
  };

  const handleAiParse = async () => {
    if (!rawMsg.trim()) return;
    setParsing(true);
    try {
      const resp = await fetch('/api/ai/parse-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: rawMsg,
          availableProducts: products.map((p) => ({ name: p.name, sellingPrice: p.sellingPrice })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data.error || 'মেসেজ পার্স করা যায়নি।', 'error');
        return;
      }
      if (data.customerName) setName(data.customerName);
      if (data.customerPhone) setPhone(data.customerPhone);
      if (data.address) setAddress(data.address);
      if (data.district) {
        setDistrict(data.district);
        if (data.district.includes('ঢাকা')) setZone('dhaka');
        else if (['গাজীপুর', 'নারায়ণগঞ্জ', 'সাভার'].some((s) => data.district.includes(s))) setZone('suburb');
        else setZone('outside');
      }
      if (data.upazila) setUpazila(data.upazila);
      if (data.notes) setCourierNote(data.notes);
      if (data.productQuery) {
        const matched = products.find(
          (p) =>
            p.name.toLowerCase().includes(String(data.productQuery).toLowerCase()) ||
            p.category.toLowerCase().includes(String(data.productQuery).toLowerCase())
        );
        if (matched) {
          const qty = Math.max(1, Number(data.quantity || 1));
          setCart([
            {
              productId: matched.id,
              name: matched.name,
              sku: matched.sku,
              quantity: qty,
              unitPrice: matched.sellingPrice,
              purchasePrice: matched.purchasePrice,
              total: qty * matched.sellingPrice,
            },
          ]);
        }
      }
      setAiOpen(false);
      showToast('মেসেজ থেকে অর্ডার তথ্য বসানো হয়েছে!', 'success');
    } catch {
      showToast('AI সার্ভারে সংযোগ করা যায়নি।', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidBDPhone(phone)) {
      showToast('সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678)।', 'error');
      return;
    }
    if (!name.trim() || !address.trim()) {
      showToast('কাস্টমারের নাম এবং সম্পূর্ণ ঠিকানা দিন।', 'error');
      return;
    }
    if (cart.length === 0) {
      showToast('অন্তত একটি প্রোডাক্ট যোগ করুন।', 'error');
      return;
    }

    setSaving(true);
    try {
      const ord = await createOrder({
        customerName: name,
        customerPhone: phone,
        altPhone,
        address,
        district,
        upazila,
        source,
        items: cart,
        discount,
        deliveryDiscount,
        deliveryCharge,
        advancePaid,
        paymentMethod,
        notes: courierNote,
        courierNote,
        internalNote,
        assignedAgent,
        weightKg,
        isReseller,
        isWholesale,
        status: 'Pending',
      });
      showToast(`অর্ডার ${ord.orderNumber} সেভ হয়েছে!`, 'success');
      navigate('/dashboard/orders');
    } catch (err) {
      showToast('অর্ডার সেভ করতে সমস্যা হয়েছে।', 'error', err instanceof Error ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Customer & Product Catalog */}
      <div className="lg:col-span-8 space-y-6">
        {/* Customer Card */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#172033]">কাস্টমার</h2>
            <button
              type="button"
              onClick={() => setAiOpen(!aiOpen)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-semibold rounded-lg transition-colors ${
                aiOpen
                  ? 'border-[#07865F] bg-[#07865F] text-white'
                  : 'border-[#07865F]/40 bg-emerald-50/70 text-[#07865F] hover:bg-emerald-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> মেসেজ থেকে বসান
            </button>
          </div>

          {/* Inline AI Paste Box directly above Phone */}
          {aiOpen && (
            <div className="p-3.5 rounded-xl border-2 border-[#07865F] bg-emerald-50/40 space-y-2.5">
              <p className="text-xs font-semibold text-[#07865F]">
                ফেসবুক, মেসেঞ্জার বা হোয়াটসঅ্যাপ মেসেজ পেস্ট করুন — নাম, ফোন, ঠিকানা ও প্রোডাক্ট অটো বসে যাবে
              </p>
              <textarea
                rows={3}
                value={rawMsg}
                onChange={(e) => setRawMsg(e.target.value)}
                placeholder="যেমন: নাসরিন আক্তার, 01712345678, বাসা ১২, মিরপুর ১০, ঢাকা। ১টা জামদানি শাড়ি পাঠাবেন।"
                className="w-full p-2.5 border border-[#E5E7EB] rounded-lg text-xs bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded-lg"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="button"
                  disabled={parsing || !rawMsg.trim()}
                  onClick={handleAiParse}
                  className="px-4 py-1.5 bg-[#07865F] text-white text-xs font-semibold rounded-lg disabled:opacity-60"
                >
                  {parsing ? 'বিশ্লেষণ হচ্ছে...' : 'তথ্য বসান'}
                </button>
              </div>
            </div>
          )}

          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={handlePhoneBlur}
              placeholder="কাস্টমারের মোবাইল নম্বর (01XXXXXXXXX)"
              className="w-full pl-10 pr-4 py-3 border-2 border-[#07865F] rounded-lg text-sm font-mono-num focus:outline-none"
            />
          </div>

          {fraudInfo && fraudInfo.totalOrders > 0 && (
            <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-[#E5E7EB] text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                পূর্বের রেকর্ড: <strong>{fraudInfo.totalOrders}টি অর্ডার</strong> ({fraudInfo.delivered} ডেলিভারি ·{' '}
                {fraudInfo.returned} রিটার্ন)
              </span>
              <span
                className={`font-bold ${
                  fraudInfo.riskLevel === 'High Risk' ? 'text-red-600' : 'text-[#07865F]'
                }`}
              >
                {fraudInfo.riskLevel === 'High Risk' ? 'উচ্চ ঝুঁকি' : 'নিরাপদ'} ({fraudInfo.successRate}%)
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">নাম *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="কাস্টমারের নাম লিখুন"
              className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-semibold text-slate-700 mb-1">ঠিকানা *</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="বাড়ি, রোড, এলাকা"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">জেলা / এলাকা</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  value={district}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDistrict(val);
                    if (val === 'ঢাকা') setZone('dhaka');
                    else if (['গাজীপুর', 'নারায়ণগঞ্জ', 'সাভার'].includes(val)) setZone('suburb');
                    else setZone('outside');
                  }}
                  className="w-full pl-9 pr-3 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
                >
                  {BD_DISTRICTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Pill Toggle Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAltPhone(!showAltPhone)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                showAltPhone ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              + বিকল্প মোবাইল নম্বর
            </button>
            <button
              type="button"
              onClick={() => setShowCourierNote(!showCourierNote)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                showCourierNote ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              + কুরিয়ারের নোট
            </button>
            <button
              type="button"
              onClick={() => setShowInternalNote(!showInternalNote)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                showInternalNote ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              + নিজেদের নোট
            </button>
            <button
              type="button"
              onClick={() => setShowAgentSelect(!showAgentSelect)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                showAgentSelect ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              + এজেন্ট দিন
            </button>
            <button
              type="button"
              onClick={() => setIsReseller(!isReseller)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                isReseller ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              রিসেলার
            </button>
            <button
              type="button"
              onClick={() => setIsWholesale(!isWholesale)}
              className={`px-2.5 py-1 rounded-full text-xs border ${
                isWholesale ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
              }`}
            >
              পাইকারি
            </button>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as OrderSource)}
              className="px-2.5 py-1 border border-[#E5E7EB] rounded-full text-xs bg-white ml-auto"
            >
              <option value="facebook">উৎস: Facebook</option>
              <option value="messenger">উৎস: Messenger</option>
              <option value="whatsapp">উৎস: WhatsApp</option>
              <option value="website">উৎস: Website</option>
              <option value="phone">উৎস: Phone</option>
              <option value="daraz">উৎস: Daraz</option>
            </select>
          </div>

          {(showAltPhone || showCourierNote || showInternalNote || showAgentSelect) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5E7EB] text-xs">
              {showAltPhone && (
                <input
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  placeholder="বিকল্প মোবাইল নম্বর"
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              )}
              {showAgentSelect && (
                <select
                  value={assignedAgent}
                  onChange={(e) => setAssignedAgent(e.target.value)}
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">এজেন্ট বেছে নিন</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.name}>{m.name}</option>
                  ))}
                </select>
              )}
              {showCourierNote && (
                <input
                  value={courierNote}
                  onChange={(e) => setCourierNote(e.target.value)}
                  placeholder="কুরিয়ার রাইডারের জন্য নির্দেশনা"
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              )}
              {showInternalNote && (
                <input
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="অফিসের নিজেদের নোট"
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              )}
            </div>
          )}
        </div>

        {/* Product Catalog Card with Category & Brand Left Filter */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#172033]">প্রোডাক্ট যোগ করুন</h2>
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="প্রোডাক্টের নাম বা SKU..."
                className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-4">
            {/* Left Mini Category & Brand Filter */}
            <div className="sm:col-span-4 space-y-3 border-r border-[#E5E7EB] pr-3 text-xs">
              <div>
                <p className="font-bold text-slate-500 mb-1.5">ক্যাটাগরি</p>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setCatFilter('All')}
                    className={`w-full flex justify-between px-2 py-1 rounded ${
                      catFilter === 'All' ? 'bg-emerald-50 text-[#07865F] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>সব ক্যাটাগরি</span>
                    <span className="font-mono-num">{products.length}</span>
                  </button>
                  {categoryCounts.map(([c, cnt]) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCatFilter(c)}
                      className={`w-full flex justify-between px-2 py-1 rounded ${
                        catFilter === c ? 'bg-emerald-50 text-[#07865F] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{c}</span>
                      <span className="font-mono-num">{cnt}</span>
                    </button>
                  ))}
                </div>
              </div>

              {brandCounts.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB]">
                  <p className="font-bold text-slate-500 mb-1.5">ব্র্যান্ড</p>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => setBrandFilter('All')}
                      className={`w-full flex justify-between px-2 py-1 rounded ${
                        brandFilter === 'All' ? 'bg-emerald-50 text-[#07865F] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>সব ব্র্যান্ড</span>
                    </button>
                    {brandCounts.map(([b, cnt]) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBrandFilter(b)}
                        className={`w-full flex justify-between px-2 py-1 rounded ${
                          brandFilter === b ? 'bg-emerald-50 text-[#07865F] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{b}</span>
                        <span className="font-mono-num">{cnt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Selectable Grid */}
            <div className="sm:col-span-8">
              {filteredProducts.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  এই ক্যাটাগরিতে কোনো প্রোডাক্ট নেই।
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addToCart(p.id)}
                      className="p-3 border border-[#E5E7EB] hover:border-[#07865F] rounded-xl flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#172033] truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                          স্টক: {p.stockQty} · {p.sku}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-xs font-bold text-[#07865F]">{formatBDT(p.sellingPrice)}</p>
                        <span className="text-[11px] text-[#07865F] font-semibold">+ যোগ</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Order Summary */}
      <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 sticky top-20">
        <h2 className="text-sm font-bold text-[#172033] pb-3 border-b border-[#E5E7EB]">অর্ডার সারাংশ</h2>

        {cart.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <ShoppingCart className="w-6 h-6 mx-auto mb-2 text-slate-300" />
            এখনো কোনো প্রোডাক্ট নেই
          </div>
        ) : (
          <div className="space-y-3 max-h-56 overflow-y-auto">
            {cart.map((it) => (
              <div key={it.productId} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#E5E7EB]">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{it.name}</p>
                  <p className="text-slate-400 font-mono-num">{formatBDT(it.unitPrice)} × {it.quantity}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateCartQty(it.productId, -1)}
                    className="w-6 h-6 border border-[#E5E7EB] rounded flex items-center justify-center"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono-num w-5 text-center">{it.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(it.productId, 1)}
                    className="w-6 h-6 border border-[#E5E7EB] rounded flex items-center justify-center"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((x) => x.productId !== it.productId))}
                    className="p-1 text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Delivery Zones */}
        <div>
          <p className="text-xs font-semibold text-slate-600 mb-2">ডেলিভারি এলাকা</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'dhaka', label: 'ঢাকার ভেতরে', price: activeStore?.deliveryInsideDhaka ?? 60 },
              { id: 'suburb', label: 'ঢাকার আশেপাশে', price: activeStore?.deliverySuburbs ?? 100 },
              { id: 'outside', label: 'ঢাকার বাইরে', price: activeStore?.deliveryOutsideDhaka ?? 120 },
              { id: 'custom', label: 'কাস্টম', price: customDelivery },
            ].map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setZone(z.id as typeof zone)}
                className={`p-2 rounded-lg border text-left text-xs transition-colors ${
                  zone === z.id
                    ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-bold'
                    : 'border-[#E5E7EB] text-slate-600'
                }`}
              >
                <p>{z.label}</p>
                <p className="font-mono-num">{z.id === 'custom' ? 'নিজস্ব' : formatBDT(z.price)}</p>
              </button>
            ))}
          </div>
          {zone === 'custom' && (
            <input
              type="number"
              min={0}
              value={customDelivery}
              onChange={(e) => setCustomDelivery(Number(e.target.value) || 0)}
              className="mt-2 w-full px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-mono-num"
              placeholder="কাস্টম ডেলিভারি চার্জ"
            />
          )}
        </div>

        {/* Adjustment Pill Chips */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setShowDiscountInput(!showDiscountInput)}
            className={`px-2.5 py-1 rounded-full text-[11px] border ${
              showDiscountInput || discount > 0 ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
            }`}
          >
            + ডিসকাউন্ট
          </button>
          <button
            type="button"
            onClick={() => setShowDelDiscountInput(!showDelDiscountInput)}
            className={`px-2.5 py-1 rounded-full text-[11px] border ${
              showDelDiscountInput || deliveryDiscount > 0 ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
            }`}
          >
            + ডেলিভারিতে ডিসকাউন্ট
          </button>
          <button
            type="button"
            onClick={() => setShowAdvanceInput(!showAdvanceInput)}
            className={`px-2.5 py-1 rounded-full text-[11px] border ${
              showAdvanceInput || advancePaid > 0 ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
            }`}
          >
            + অগ্রিম
          </button>
          <button
            type="button"
            onClick={() => {
              setAdvanceReceivedFlag(!advanceReceivedFlag);
              if (!advanceReceivedFlag && advancePaid === 0 && subtotal > 0) setAdvancePaid(effectiveDelivery || 100);
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] border ${
              advanceReceivedFlag ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
            }`}
          >
            + অগ্রিম পেয়েছি
          </button>
          <button
            type="button"
            onClick={() => setShowWeightInput(!showWeightInput)}
            className={`px-2.5 py-1 rounded-full text-[11px] border ${
              showWeightInput ? 'border-[#07865F] bg-emerald-50 text-[#07865F] font-semibold' : 'border-dashed border-slate-300 text-slate-600'
            }`}
          >
            + ওজন ({weightKg} কেজি)
          </button>
        </div>

        {(showDiscountInput || showDelDiscountInput || showAdvanceInput || showWeightInput) && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {showDiscountInput && (
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ডিসকাউন্ট (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            )}
            {showDelDiscountInput && (
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ডেলিভারি ছাড় (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={deliveryDiscount}
                  onChange={(e) => setDeliveryDiscount(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            )}
            {showAdvanceInput && (
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">অগ্রিম (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            )}
            {showWeightInput && (
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ওজন (কেজি)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 0.5)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">পেমেন্ট মেথড</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg text-xs bg-white"
          >
            <option value="cod">Cash on Delivery (COD)</option>
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
            <option value="sslcommerz">SSLCommerz / Card</option>
          </select>
        </div>

        <div className="pt-3 border-t border-[#E5E7EB] space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>প্রোডাক্টের দাম</span>
            <span className="font-mono-num">{formatBDT(subtotal)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>ডেলিভারি চার্জ</span>
            <span className="font-mono-num">{formatBDT(effectiveDelivery)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>ডিসকাউন্ট</span>
              <span className="font-mono-num">-{formatBDT(discount)}</span>
            </div>
          )}
          {advancePaid > 0 && (
            <div className="flex justify-between text-[#07865F]">
              <span>অগ্রিম প্রাপ্ত</span>
              <span className="font-mono-num">-{formatBDT(advancePaid)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-[#172033] pt-2 border-t border-[#E5E7EB]">
            <span>কুরিয়ারে প্রদেয় (COD)</span>
            <span className="font-mono-num text-[#07865F]">{formatBDT(dueCod)}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard/orders')}
            className="py-2.5 bg-slate-800 text-white text-xs font-semibold rounded-lg"
          >
            ক্যানসেল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="col-span-2 py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-bold rounded-lg disabled:opacity-60"
          >
            {saving ? 'সেভ হচ্ছে...' : 'অর্ডার সেভ করুন'}
          </button>
        </div>
      </div>
    </form>
  );
};
