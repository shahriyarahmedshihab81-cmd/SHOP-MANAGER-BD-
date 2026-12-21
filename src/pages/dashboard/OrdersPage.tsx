import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Download,
  Upload,
  Plus,
  Printer,
  Copy,
  Trash2,
  Eye,
  X,
  Truck,
  Filter,
  Columns3,
} from 'lucide-react';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Order, OrderStatus, CourierName } from '../../types';
import { formatBDT, formatDateBD, exportToCSV, BD_DISTRICTS } from '../../lib/formatters';
import { getMemberCapabilities } from '../../lib/permissions';

const STATUS_LIST: ('All' | OrderStatus)[] = [
  'All',
  'Pending',
  'Confirmed',
  'On Hold',
  'Processing',
  'Packed',
  'Ready to Ship',
  'Booked',
  'In Transit',
  'Partial Delivery',
  'Delivered',
  'Returned',
  'Lost',
  'Cancelled',
];

const STATUS_BN: Record<string, string> = {
  All: 'সব অর্ডার',
  Pending: 'পেন্ডিং',
  Confirmed: 'কনফার্ম',
  'On Hold': 'হোল্ডে আছে',
  Processing: 'প্রসেসিং',
  Packed: 'প্যাক হয়েছে',
  'Ready to Ship': 'রেডি টু শিপ',
  Booked: 'বুক হয়েছে',
  'Picked Up': 'পিকআপ হয়েছে',
  'In Transit': 'পথে আছে',
  'Partial Delivery': 'আংশিক ডেলিভারি',
  Delivered: 'ডেলিভারি',
  Returned: 'ফেরত',
  Lost: 'হারিয়ে গেছে',
  Cancelled: 'ক্যানসেল',
};

export const OrdersPage: React.FC = () => {
  const { activeStore, currentMember, user } = useAuth();
  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const { orders, products, members, updateOrderStatus, deleteOrder, createOrder, bookCourierParcel } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = (searchParams.get('status') as 'All' | OrderStatus) || 'All';
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>(initialStatus);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');

  useEffect(() => {
    const st = (searchParams.get('status') as 'All' | OrderStatus) || 'All';
    setStatusFilter(st);
    const sq = searchParams.get('search');
    if (sq !== null) setSearchQuery(sq);
  }, [searchParams]);

  // Slide-over Filter Drawer states
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [productFilter, setProductFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [agentFilter, setAgentFilter] = useState('All');
  const [fraudFilter, setFraudFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [onlyDuplicate, setOnlyDuplicate] = useState(false);
  const [onlyCallbackDue, setOnlyCallbackDue] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [onlyHighRisk, setOnlyHighRisk] = useState(false);
  const [onlyReseller, setOnlyReseller] = useState(false);
  const [onlyWholesale, setOnlyWholesale] = useState(false);

  // Column Chooser
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    order: true,
    customer: true,
    product: true,
    source: true,
    status: true,
    fraud: true,
    total: true,
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>('Confirmed');
  const [bulkCourier, setBulkCourier] = useState<CourierName>('Steadfast');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');

  const phoneCounts = useMemo(() => {
    const map: Record<string, number> = {};
    orders.forEach((o) => {
      map[o.customerPhone] = (map[o.customerPhone] || 0) + 1;
    });
    return map;
  }, [orders]);

  const kpis = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    const returned = orders.filter((o) => o.status === 'Returned').length;
    return { total, pending, delivered, returned };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (districtFilter !== 'All' && o.district !== districtFilter) return false;
      if (sourceFilter !== 'All' && (o.source || 'facebook') !== sourceFilter) return false;
      if (agentFilter !== 'All' && (o.assignedAgent || '') !== agentFilter) return false;
      if (fraudFilter !== 'All' && (o.riskLevel || 'Low Risk') !== fraudFilter) return false;
      if (paymentFilter !== 'All' && (o.paymentMethod || 'cod') !== paymentFilter) return false;
      if (productFilter !== 'All' && !(o.items || []).some((it) => it.productId === productFilter)) return false;
      if (onlyDuplicate && (phoneCounts[o.customerPhone] || 0) <= 1) return false;
      if (onlyCallbackDue && !o.callbackAt) return false;
      if (onlyFlagged && !o.isFlagged) return false;
      if (onlyHighRisk && o.riskLevel !== 'High Risk') return false;
      if (onlyReseller && !o.isReseller) return false;
      if (onlyWholesale && !o.isWholesale) return false;

      if (dateFrom || dateTo) {
        const dStr = o.createdAt?.toDate ? o.createdAt.toDate().toISOString().slice(0, 10) : '';
        if (dateFrom && dStr && dStr < dateFrom) return false;
        if (dateTo && dStr && dStr > dateTo) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          (o.trackingCode || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    orders,
    statusFilter,
    districtFilter,
    sourceFilter,
    agentFilter,
    fraudFilter,
    paymentFilter,
    productFilter,
    onlyDuplicate,
    onlyCallbackDue,
    onlyFlagged,
    onlyHighRisk,
    onlyReseller,
    onlyWholesale,
    dateFrom,
    dateTo,
    searchQuery,
    phoneCounts,
  ]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredOrders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredOrders.map((o) => o.id));
    }
  };

  const handleBulkUpdate = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirmAction({
      title: 'বাল্ক স্ট্যাটাস আপডেট',
      message: `নির্বাচিত ${selectedIds.length}টি অর্ডারের স্ট্যাটাস "${STATUS_BN[bulkStatus] || bulkStatus}" করবেন?`,
    });
    if (!ok) return;
    for (const id of selectedIds) {
      const ord = orders.find((o) => o.id === id);
      if (ord) await updateOrderStatus(ord, bulkStatus);
    }
    setSelectedIds([]);
    showToast(`${selectedIds.length}টি অর্ডার আপডেট হয়েছে।`, 'success');
  };

  const handleBulkBook = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirmAction({
      title: `${bulkCourier}-এ বাল্ক বুকিং`,
      message: `নির্বাচিত ${selectedIds.length}টি অর্ডার ${bulkCourier} কুরিয়ারে বুক করবেন?`,
    });
    if (!ok) return;
    let count = 0;
    for (const id of selectedIds) {
      const ord = orders.find((o) => o.id === id);
      if (ord && !ord.trackingCode) {
        await bookCourierParcel(ord, bulkCourier);
        count++;
      }
    }
    setSelectedIds([]);
    showToast(`${count}টি পার্সেল ${bulkCourier}-এ বুক হয়েছে।`, 'success');
  };

  const handleDuplicate = async (ord: Order) => {
    try {
      await createOrder({
        customerName: ord.customerName,
        customerPhone: ord.customerPhone,
        altPhone: ord.altPhone,
        address: ord.address,
        district: ord.district,
        upazila: ord.upazila,
        source: ord.source || 'phone',
        items: ord.items || [],
        discount: ord.discount || 0,
        deliveryCharge: ord.deliveryCharge || 60,
        advancePaid: 0,
        paymentMethod: ord.paymentMethod || 'cod',
        notes: `ডুপ্লিকেট (${ord.orderNumber})`,
        status: 'Pending',
      });
      showToast('অর্ডারটি ডুপ্লিকেট করা হয়েছে।', 'success');
    } catch {
      showToast('ডুপ্লিকেট করতে সমস্যা হয়েছে।', 'error');
    }
  };

  const handleDelete = async (ord: Order) => {
    const ok = await confirmAction({
      title: 'অর্ডার মুছে ফেলবেন?',
      message: `অর্ডার ${ord.orderNumber} (${ord.customerName}) স্থায়ীভাবে মুছে যাবে।`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
    });
    if (!ok) return;
    await deleteOrder(ord.id);
    showToast('অর্ডার মুছে ফেলা হয়েছে।', 'success');
  };

  const handleExportCSV = () => {
    exportToCSV(
      `orders_${activeStore?.slug || 'store'}.csv`,
      ['অর্ডার নম্বর', 'তারিখ', 'কাস্টমার', 'ফোন', 'ঠিকানা', 'জেলা', 'মোট টাকা', 'স্ট্যাটাস', 'কুরিয়ার', 'ট্র্যাকিং'],
      filteredOrders.map((o) => [
        o.orderNumber,
        formatDateBD(o.createdAt),
        o.customerName,
        o.customerPhone,
        o.address,
        o.district || '',
        o.totalAmount,
        o.status,
        o.courierName || '',
        o.trackingCode || '',
      ])
    );
    showToast('Excel/CSV ফাইল ডাউনলোড হয়েছে।', 'success');
  };

  const handleImportCSV = async () => {
    const lines = csvText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let imported = 0;
    for (const line of lines) {
      const [name, phone, address, district, amountStr] = line.split(',').map((s) => s?.trim() || '');
      if (!name || !phone || !address) continue;
      const amt = Number(amountStr) || 1000;
      await createOrder({
        customerName: name,
        customerPhone: phone,
        address,
        district: district || 'ঢাকা',
        source: 'website',
        items: [{ productId: 'imported', name: 'ইম্পোর্টেড প্রোডাক্ট', quantity: 1, unitPrice: amt, total: amt }],
        discount: 0,
        deliveryCharge: 60,
        advancePaid: 0,
        paymentMethod: 'cod',
        status: 'Pending',
      });
      imported++;
    }
    setImportOpen(false);
    setCsvText('');
    showToast(`${imported}টি অর্ডার ইম্পোর্ট হয়েছে।`, 'success');
  };

  const resetFilters = () => {
    setProductFilter('All');
    setSourceFilter('All');
    setAgentFilter('All');
    setFraudFilter('All');
    setPaymentFilter('All');
    setDistrictFilter('All');
    setDateFrom('');
    setDateTo('');
    setOnlyDuplicate(false);
    setOnlyCallbackDue(false);
    setOnlyFlagged(false);
    setOnlyHighRisk(false);
    setOnlyReseller(false);
    setOnlyWholesale(false);
  };

  return (
    <div className="space-y-4">
      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">মোট অর্ডার</p>
          <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{kpis.total}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">কনফার্মের অপেক্ষায়</p>
          <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">{kpis.pending}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">ডেলিভারি হয়েছে</p>
          <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">{kpis.delivered}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">রিটার্ন</p>
          <p className="text-2xl font-bold font-mono-num text-red-600 mt-1">{kpis.returned}</p>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {STATUS_LIST.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setStatusFilter(st);
              setSearchParams(st === 'All' ? {} : { status: st });
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
              statusFilter === st
                ? 'bg-[#07865F] text-white'
                : 'bg-white border border-[#E5E7EB] text-slate-600 hover:text-[#172033]'
            }`}
          >
            {STATUS_BN[st] || st}
          </button>
        ))}
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="অর্ডার নম্বর, মোবাইল, নাম বা ট্র্যাকিং কোড"
              className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#07865F]"
            />
          </div>
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold bg-white"
          >
            <Filter className="w-3.5 h-3.5 text-[#07865F]" /> ফিল্টার
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnsOpen(!columnsOpen)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-xs font-semibold bg-white"
            >
              <Columns3 className="w-3.5 h-3.5 text-slate-500" /> কলাম
            </button>
            {columnsOpen && (
              <div className="absolute left-0 top-10 w-44 bg-white border border-[#E5E7EB] rounded-xl shadow-xl p-2 z-20 text-xs space-y-1">
                {(
                  [
                    ['order', 'অর্ডার নম্বর'],
                    ['customer', 'কাস্টমার'],
                    ['product', 'প্রোডাক্ট'],
                    ['source', 'উৎস'],
                    ['status', 'স্ট্যাটাস'],
                    ['fraud', 'ফ্রড চেক'],
                    ['total', 'মোট টাকা'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleCols[k]}
                      onChange={(e) => setVisibleCols({ ...visibleCols, [k]: e.target.checked })}
                      className="accent-[#07865F]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] hover:bg-slate-50 text-xs font-semibold rounded-lg"
          >
            <Upload className="w-3.5 h-3.5" /> CSV ইম্পোর্ট
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] hover:bg-slate-50 text-xs font-semibold rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> এক্সপোর্ট
          </button>
          <Link
            to="/dashboard/orders/new"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> নতুন অর্ডার
          </Link>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-emerald-50 border border-[#07865F]/30 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#07865F]">{selectedIds.length}টি অর্ডার নির্বাচিত</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
              className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg text-xs bg-white"
            >
              {STATUS_LIST.filter((s) => s !== 'All').map((s) => (
                <option key={s} value={s}>{STATUS_BN[s] || s}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkUpdate}
              className="px-3 py-1.5 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              স্ট্যাটাস আপডেট
            </button>
            <select
              value={bulkCourier}
              onChange={(e) => setBulkCourier(e.target.value as CourierName)}
              className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg text-xs bg-white"
            >
              {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkBook}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg"
            >
              <Truck className="w-3.5 h-3.5" /> বাল্ক বুকিং
            </button>
          </div>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-600">কোনো অর্ডার পাওয়া যায়নি</p>
            <p className="text-xs text-slate-400 mt-1">ফিল্টার পরিবর্তন করুন অথবা নতুন অর্ডার তৈরি করুন।</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filteredOrders.length && filteredOrders.length > 0}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  {visibleCols.order && <th className="py-3 px-3">অর্ডার</th>}
                  {visibleCols.customer && <th className="py-3 px-3">কাস্টমার</th>}
                  {visibleCols.product && <th className="py-3 px-3">প্রোডাক্ট</th>}
                  {visibleCols.source && <th className="py-3 px-3">উৎস</th>}
                  {visibleCols.status && <th className="py-3 px-3">স্ট্যাটাস</th>}
                  {visibleCols.fraud && <th className="py-3 px-3">ফ্রড চেক</th>}
                  {visibleCols.total && <th className="py-3 px-3 text-right">মোট</th>}
                  <th className="py-3 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredOrders.map((o) => {
                  const riskColor =
                    o.riskLevel === 'High Risk'
                      ? 'text-red-700'
                      : o.riskLevel === 'Medium Risk'
                        ? 'text-amber-700'
                        : 'text-[#07865F]';
                  const firstItem = o.items?.[0];
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={() => toggleSelect(o.id)}
                        />
                      </td>
                      {visibleCols.order && (
                        <td className="py-3 px-3">
                          <p className="font-mono-num font-bold text-[#07865F] text-xs">{o.orderNumber}</p>
                          <p className="text-[11px] text-slate-400">{formatDateBD(o.createdAt)}</p>
                        </td>
                      )}
                      {visibleCols.customer && (
                        <td className="py-3 px-3">
                          <p className="font-semibold text-xs text-[#172033]">{o.customerName}</p>
                          <p className="text-[11px] font-mono-num text-slate-500">{o.customerPhone}</p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{o.district || o.address}</p>
                        </td>
                      )}
                      {visibleCols.product && (
                        <td className="py-3 px-3 text-xs">
                          {firstItem ? (
                            <>
                              <p className="font-medium truncate max-w-[180px]">
                                {firstItem.name} x{firstItem.quantity}
                              </p>
                              {(o.items?.length || 0) > 1 && (
                                <p className="text-[11px] text-slate-400">আরও {(o.items?.length || 1) - 1}টি প্রোডাক্ট</p>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      )}
                      {visibleCols.source && (
                        <td className="py-3 px-3 text-xs capitalize text-slate-600">{o.source || 'facebook'}</td>
                      )}
                      {visibleCols.status && (
                        <td className="py-3 px-3">
                          <select
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o, e.target.value as OrderStatus)}
                            className="text-xs font-semibold border border-[#E5E7EB] rounded-md px-2 py-1 bg-white"
                          >
                            {STATUS_LIST.filter((s) => s !== 'All').map((st) => (
                              <option key={st} value={st}>{STATUS_BN[st] || st}</option>
                            ))}
                          </select>
                          {o.trackingCode && (
                            <p className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                              {o.courierName}: {o.trackingCode}
                            </p>
                          )}
                        </td>
                      )}
                      {visibleCols.fraud && (
                        <td className="py-3 px-3 text-xs">
                          <span className={`font-semibold tabular-nums ${riskColor}`}>
                            {o.riskLevel === 'High Risk' ? 'উচ্চ ঝুঁকি' : o.riskLevel === 'Medium Risk' ? 'মাঝারি ঝুঁকি' : 'নিরাপদ'}{' '}
                            ({100 - (o.fraudScore || 10)}%)
                          </span>
                        </td>
                      )}
                      {visibleCols.total && (
                        <td className="py-3 px-3 text-right">
                          <p className="font-mono-num font-bold text-xs">{formatBDT(o.totalAmount)}</p>
                          <p className="text-[10px] text-slate-400 uppercase">{o.paymentMethod || 'COD'}</p>
                        </td>
                      )}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(o)}
                            className="p-1.5 text-slate-500 hover:text-[#07865F] rounded"
                            title="বিস্তারিত"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            className="p-1.5 text-slate-500 hover:text-[#07865F] rounded"
                            title="ইনভয়েস প্রিন্ট"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(o)}
                            className="p-1.5 text-slate-500 hover:text-sky-600 rounded"
                            title="ডুপ্লিকেট"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {caps.isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDelete(o)}
                              className="p-1.5 text-slate-500 hover:text-red-600 rounded"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-Over Filter Drawer */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-sm bg-white h-full p-5 shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">অর্ডার ফিল্টার</h3>
                <button type="button" onClick={() => setFilterDrawerOpen(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div>
                <label className="block font-semibold mb-1">প্রোডাক্ট</label>
                <select
                  value={productFilter}
                  onChange={(e) => setProductFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব প্রোডাক্ট</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">উৎস</label>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="All">সব উৎস</option>
                    <option value="facebook">Facebook</option>
                    <option value="messenger">Messenger</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="website">Website</option>
                    <option value="phone">Phone</option>
                    <option value="pos">POS</option>
                    <option value="daraz">Daraz</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">এজেন্ট</label>
                  <select
                    value={agentFilter}
                    onChange={(e) => setAgentFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="All">সব এজেন্ট</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">ফ্রড চেক</label>
                  <select
                    value={fraudFilter}
                    onChange={(e) => setFraudFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="All">সব</option>
                    <option value="Low Risk">নিরাপদ</option>
                    <option value="Medium Risk">মাঝারি ঝুঁকি</option>
                    <option value="High Risk">উচ্চ ঝুঁকি</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">পেমেন্ট</label>
                  <select
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="All">সব</option>
                    <option value="cod">COD</option>
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="sslcommerz">SSLCommerz</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">জেলা</label>
                <select
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব জেলা</option>
                  {BD_DISTRICTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">শুরুর তারিখ</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">শেষ তারিখ</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#E5E7EB] space-y-2">
                {(
                  [
                    ['শুধু ডুপ্লিকেট', onlyDuplicate, setOnlyDuplicate],
                    ['আবার কল করার সময় হয়েছে', onlyCallbackDue, setOnlyCallbackDue],
                    ['দেখে নিতে হবে', onlyFlagged, setOnlyFlagged],
                    ['ফেরতের ঝুঁকি বেশি', onlyHighRisk, setOnlyHighRisk],
                    ['রিসেলারের অর্ডার', onlyReseller, setOnlyReseller],
                    ['পাইকারি অর্ডার', onlyWholesale, setOnlyWholesale],
                  ] as const
                ).map(([lbl, checked, setter]) => (
                  <label key={lbl} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setter(e.target.checked)}
                      className="accent-[#07865F]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-[#E5E7EB] flex gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="flex-1 py-2 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                রিসেট
              </button>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="flex-1 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold"
              >
                দেখুন ({filteredOrders.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-[#E5E7EB] shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB] no-print">
              <h3 className="font-bold text-sm">ইনভয়েস প্রিভিউ</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" /> প্রিন্ট / PDF
                </button>
                <button type="button" onClick={() => setInvoiceOrder(null)} className="p-1 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-lg font-bold text-[#172033]">{activeStore?.name}</h4>
                  <p className="text-xs text-slate-500">{activeStore?.address}</p>
                  <p className="text-xs text-slate-500">{activeStore?.phone}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono-num font-bold text-[#07865F]">{invoiceOrder.orderNumber}</p>
                  <p className="text-xs text-slate-500">{formatDateBD(invoiceOrder.createdAt)}</p>
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-[#E5E7EB] text-xs space-y-1">
                <p className="font-bold">{invoiceOrder.customerName}</p>
                <p className="font-mono-num">{invoiceOrder.customerPhone}</p>
                <p>{invoiceOrder.address}</p>
              </div>
              <table className="w-full text-xs border-t border-b border-[#E5E7EB]">
                <thead>
                  <tr className="text-slate-500 border-b border-[#E5E7EB]">
                    <th className="py-2 text-left">প্রোডাক্ট</th>
                    <th className="py-2 text-center">পরিমাণ</th>
                    <th className="py-2 text-right">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {(invoiceOrder.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2">{it.name}</td>
                      <td className="py-2 text-center font-mono-num">{it.quantity}</td>
                      <td className="py-2 text-right font-mono-num">{formatBDT(it.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 text-xs text-right">
                <p>ডেলিভারি চার্জ: <span className="font-mono-num">{formatBDT(invoiceOrder.deliveryCharge)}</span></p>
                {(invoiceOrder.discount || 0) > 0 && (
                  <p>ডিসকাউন্ট: <span className="font-mono-num">-{formatBDT(invoiceOrder.discount)}</span></p>
                )}
                {(invoiceOrder.advancePaid || 0) > 0 && (
                  <p>অগ্রিম: <span className="font-mono-num">-{formatBDT(invoiceOrder.advancePaid)}</span></p>
                )}
                <p className="text-base font-bold text-[#07865F] pt-1">
                  মোট প্রদেয় (COD): <span className="font-mono-num">{formatBDT(invoiceOrder.totalAmount - (invoiceOrder.advancePaid || 0))}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 border border-[#E5E7EB] shadow-xl space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-[#E5E7EB]">
              <h3 className="font-bold text-sm">অর্ডার বিস্তারিত · {detailOrder.orderNumber}</h3>
              <button type="button" onClick={() => setDetailOrder(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs space-y-2">
              <p><strong>কাস্টমার:</strong> {detailOrder.customerName} ({detailOrder.customerPhone})</p>
              <p><strong>ঠিকানা:</strong> {detailOrder.address} ({detailOrder.district})</p>
              <p><strong>স্ট্যাটাস:</strong> {STATUS_BN[detailOrder.status] || detailOrder.status}</p>
              <p><strong>কুরিয়ার:</strong> {detailOrder.courierName || 'এখনো বুক হয়নি'} {detailOrder.trackingCode ? `(${detailOrder.trackingCode})` : ''}</p>
              {detailOrder.assignedAgent && <p><strong>এজেন্ট:</strong> {detailOrder.assignedAgent}</p>}
              <p><strong>স্টক আপডেট:</strong> {detailOrder.stockDeducted ? 'স্টক থেকে কাটা হয়েছে' : 'কাটা হয়নি'}</p>
              {detailOrder.courierNote && <p><strong>কুরিয়ার নোট:</strong> {detailOrder.courierNote}</p>}
              {detailOrder.notes && <p><strong>নোট:</strong> {detailOrder.notes}</p>}
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-[#E5E7EB] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">বাল্ক অর্ডার CSV ইম্পোর্ট</h3>
              <button type="button" onClick={() => setImportOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-500">
              প্রতি লাইনে লিখুন: <code className="bg-slate-100 px-1">নাম, মোবাইল, ঠিকানা, জেলা, মোট টাকা</code>
            </p>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'রহিম উদ্দিন, 01711223344, মিরপুর ১০, ঢাকা, 1450\nসালমা বেগম, 0181223344, আগ্রাবাদ, চট্টগ্রাম, 2650'}
              className="w-full p-3 border border-[#E5E7EB] rounded-lg text-xs font-mono-num"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportOpen(false)} className="px-4 py-2 text-xs bg-slate-100 rounded-lg">
                বাতিল
              </button>
              <button type="button" onClick={handleImportCSV} className="px-4 py-2 text-xs bg-[#07865F] text-white font-semibold rounded-lg">
                ইম্পোর্ট করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
