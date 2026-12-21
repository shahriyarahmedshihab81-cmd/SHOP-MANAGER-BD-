import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Store,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  X,
  Clock,
  Monitor,
  Filter,
  Columns3,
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
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { CashAccountRecord, OrderItem, PosCounterRecord, PosSale } from '../../types';
import { createSafeId, formatBDT, formatDateBD } from '../../lib/formatters';

interface CashShift {
  id: string;
  storeId: string;
  counterId?: string;
  counterName?: string;
  cashierName: string;
  openingCash: number;
  closingCash?: number;
  expectedCash?: number;
  status: 'open' | 'closed';
  note?: string;
  createdAt?: { toDate: () => Date };
}

export const PosPage: React.FC = () => {
  const { activeStore, userProfile } = useAuth();
  const { products, posSales, adjustProductStock, addTransaction } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState<'counters' | 'terminal' | 'shifts' | 'history'>('counters');
  const [counters, setCounters] = useState<PosCounterRecord[]>([]);
  const [counterFilter, setCounterFilter] = useState<'all' | 'free' | 'shift_active'>('all');
  const [activeCounter, setActiveCounter] = useState<PosCounterRecord | null>(null);
  const [cashAccounts, setCashAccounts] = useState<CashAccountRecord[]>([]);

  // New Counter Modal
  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cCashAcc, setCCashAcc] = useState('');
  const [cBkashAcc, setCBkashAcc] = useState('');
  const [cNagadAcc, setCNagadAcc] = useState('');
  const [cCardAcc, setCCardAcc] = useState('');

  // Shifts
  const [shifts, setShifts] = useState<CashShift[]>([]);
  const [shiftSubTab, setShiftSubTab] = useState<'all' | 'mismatch'>('all');
  const [shiftFilterOpen, setShiftFilterOpen] = useState(false);
  const [shiftFilterStatus, setShiftFilterStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [shiftColOpen, setShiftColOpen] = useState(false);
  const [shiftCols, setShiftCols] = useState({
    date: true,
    counter: true,
    cashier: true,
    opening: true,
    expected: true,
    closing: true,
    diff: true,
    status: true,
  });

  const [openingCash, setOpeningCash] = useState('1000');
  const [closingCash, setClosingCash] = useState('');
  const [shiftNote, setShiftNote] = useState('');

  // Terminal State
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [custName, setCustName] = useState('ওয়াক-ইন কাস্টমার');
  const [custPhone, setCustPhone] = useState('');
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [payMethod, setPayMethod] = useState<PosSale['paymentMethod']>('cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [receiptSale, setReceiptSale] = useState<PosSale | null>(null);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'counters' || t === 'terminal' || t === 'shifts' || t === 'history') {
      setTab(t);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'cash_shifts'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setShifts(snap.docs.map((d) => d.data() as CashShift)),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'pos_counters'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => setCounters(snap.docs.map((d) => d.data() as PosCounterRecord)),
      () => {}
    );
    const u3 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'cash_accounts'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setCashAccounts(snap.docs.map((d) => d.data() as CashAccountRecord)),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [activeStore?.id]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        p.stockQty > 0 &&
        (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q))
    );
  }, [products, search]);

  const subtotal = useMemo(() => cart.reduce((s, it) => s + it.total, 0), [cart]);
  const tax = Math.round(((subtotal - discount) * taxPercent) / 100);
  const total = Math.max(0, subtotal - discount + Math.max(0, tax));
  const actualPaid = paidAmount !== '' ? Number(paidAmount) : payMethod === 'due' ? 0 : total;
  const dueAmount = Math.max(0, total - actualPaid);

  const handleCreateCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !cName.trim()) return;
    const id = createSafeId('cnt');
    await setDoc(doc(db, 'stores', activeStore.id, 'pos_counters', id), {
      id,
      storeId: activeStore.id,
      name: cName.trim(),
      cashAccountId: cCashAcc,
      bkashAccountId: cBkashAcc,
      nagadAccountId: cNagadAcc,
      cardAccountId: cCardAcc,
      status: 'free',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setCounterModalOpen(false);
    setCName('');
    showToast('নতুন POS কাউন্টার যুক্ত হয়েছে!', 'success');
  };

  const handleStartCounterShift = async (cnt: PosCounterRecord) => {
    if (!activeStore) return;
    if (cnt.status === 'free') {
      const shId = createSafeId('shf');
      await setDoc(doc(db, 'stores', activeStore.id, 'cash_shifts', shId), {
        id: shId,
        storeId: activeStore.id,
        counterId: cnt.id,
        counterName: cnt.name,
        cashierName: userProfile?.name || 'ক্যাশিয়ার',
        openingCash: Number(openingCash) || 1000,
        status: 'open',
        note: `${cnt.name} শিফট`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'stores', activeStore.id, 'pos_counters', cnt.id), {
        status: 'shift_active',
        activeCashier: userProfile?.name || 'ক্যাশিয়ার',
        openingCash: Number(openingCash) || 1000,
        updatedAt: serverTimestamp(),
      });
    }
    setActiveCounter(cnt);
    setTab('terminal');
  };

  const handleDeleteCounter = async (cnt: PosCounterRecord) => {
    if (!activeStore) return;
    const ok = await confirmAction({
      title: 'কাউন্টার ডিলিট করবেন?',
      message: `"${cnt.name}" কাউন্টারটি মুছে ফেলবেন?`,
      confirmLabel: 'ডিলিট',
      danger: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'stores', activeStore.id, 'pos_counters', cnt.id));
    showToast('কাউন্টার মুছে ফেলা হয়েছে।', 'info');
  };

  const addItem = (prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) return;
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === p.id);
      if (ex) {
        if (ex.quantity >= p.stockQty) {
          showToast('স্টকের চেয়ে বেশি পরিমাণ যোগ করা যাবে না।', 'error');
          return prev;
        }
        return prev.map((i) =>
          i.productId === p.id ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice } : i
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          quantity: 1,
          unitPrice: p.sellingPrice,
          purchasePrice: p.purchasePrice,
          total: p.sellingPrice,
        },
      ];
    });
  };

  const updateQty = (prodId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.productId !== prodId) return i;
          const next = i.quantity + delta;
          if (next <= 0) return null;
          return { ...i, quantity: next, total: next * i.unitPrice };
        })
        .filter(Boolean) as OrderItem[]
    );
  };

  const handleCompleteSale = async () => {
    if (!activeStore || cart.length === 0) {
      showToast('প্রথমে কার্টে প্রোডাক্ট যোগ করুন।', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = createSafeId('pos');
      const invoiceNumber = `POS-${Date.now().toString().slice(-6)}`;
      const sale: PosSale = {
        id,
        storeId: activeStore.id,
        invoiceNumber,
        customerName: custName.trim() || 'ওয়াক-ইন কাস্টমার',
        customerPhone: custPhone.trim(),
        items: cart,
        subtotal,
        discount,
        tax: Math.max(0, tax),
        total,
        paymentMethod: payMethod,
        paidAmount: actualPaid,
        dueAmount,
      };

      await setDoc(doc(db, 'stores', activeStore.id, 'pos_sales', id), {
        ...sale,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const item of cart) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          await adjustProductStock(prod, -item.quantity, 'order_deduction', `POS ${invoiceNumber}`);
        }
      }

      if (actualPaid > 0) {
        await addTransaction({
          type: 'income',
          category: 'POS দোকান বিক্রি',
          amount: actualPaid,
          description: `POS ইনভয়েস ${invoiceNumber} (${sale.customerName})`,
          referenceId: id,
          date: new Date().toISOString().slice(0, 10),
        });
      }

      setReceiptSale(sale);
      setCart([]);
      setDiscount(0);
      setPaidAmount('');
      showToast('POS বিক্রি সম্পন্ন হয়েছে!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${activeStore.id}/pos_sales`);
    } finally {
      setSaving(false);
    }
  };

  const activeShift = shifts.find((s) => s.status === 'open');
  const todayCashPos = posSales
    .filter((s) => s.paymentMethod === 'cash')
    .reduce((sum, s) => sum + s.paidAmount, 0);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    const id = createSafeId('shf');
    await setDoc(doc(db, 'stores', activeStore.id, 'cash_shifts', id), {
      id,
      storeId: activeStore.id,
      counterId: activeCounter?.id || '',
      counterName: activeCounter?.name || 'মূল কাউন্টার',
      cashierName: userProfile?.name || 'ক্যাশিয়ার',
      openingCash: Math.max(0, Number(openingCash) || 0),
      status: 'open',
      note: shiftNote.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (activeCounter) {
      await updateDoc(doc(db, 'stores', activeStore.id, 'pos_counters', activeCounter.id), {
        status: 'shift_active',
        activeCashier: userProfile?.name || 'ক্যাশিয়ার',
        openingCash: Math.max(0, Number(openingCash) || 0),
        updatedAt: serverTimestamp(),
      });
    }
    setShiftNote('');
    showToast('নতুন ক্যাশ শিফট শুরু হয়েছে!', 'success');
  };

  const handleCloseShift = async (shift: CashShift) => {
    if (!activeStore) return;
    const expected = shift.openingCash + todayCashPos;
    const closedVal = Number(closingCash || expected);
    await updateDoc(doc(db, 'stores', activeStore.id, 'cash_shifts', shift.id), {
      closingCash: closedVal,
      expectedCash: expected,
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
    if (shift.counterId) {
      const cnt = counters.find((c) => c.id === shift.counterId);
      if (cnt) {
        await updateDoc(doc(db, 'stores', activeStore.id, 'pos_counters', cnt.id), {
          status: 'free',
          updatedAt: serverTimestamp(),
        });
      }
    }
    setClosingCash('');
    showToast('ক্যাশ শিফট ক্লোজ করা হয়েছে!', 'success');
  };

  const filteredCounters = useMemo(
    () => counters.filter((c) => counterFilter === 'all' || c.status === counterFilter),
    [counters, counterFilter]
  );

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (shiftFilterStatus !== 'all' && s.status !== shiftFilterStatus) return false;
      if (shiftSubTab === 'mismatch') {
        if (s.status !== 'closed' || s.closingCash === undefined || s.expectedCash === undefined) return false;
        return s.closingCash !== s.expectedCash;
      }
      return true;
    });
  }, [shifts, shiftSubTab, shiftFilterStatus]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">দোকানে বিক্রি (POS) ও কাউন্টার</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            কাউন্টার সেটআপ, ক্যাশ শিফট, দ্রুত বিল ও রসিদ প্রিন্ট পরিচালনা করুন
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['counters', `কাউন্টার (${counters.length})`],
              ['terminal', 'বিক্রির স্ক্রিন'],
              ['shifts', `ক্যাশ শিফট (${shifts.length})`],
              ['history', `বিক্রির তালিকা (${posSales.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* TAB: COUNTERS */}
      {tab === 'counters' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  ['all', `সব (${counters.length})`],
                  ['free', 'খালি'],
                  ['shift_active', 'শিফট চলছে'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCounterFilter(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    counterFilter === k ? 'bg-[#172033] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCounterModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              <Plus className="w-4 h-4" /> নতুন কাউন্টার
            </button>
          </div>

          {filteredCounters.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-3">
              <Monitor className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-[#172033]">কোনো POS কাউন্টার যুক্ত নেই</p>
              <p className="text-xs text-slate-500">
                কাউন্টার তৈরি করে ক্যাশ/বিকাশ/নগদ খাতা লিংক করুন অথবা সরাসরি বিক্রির স্ক্রিনে যান
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCounterModalOpen(true)}
                  className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                >
                  + প্রথম কাউন্টার তৈরি করুন
                </button>
                <button
                  type="button"
                  onClick={() => setTab('terminal')}
                  className="px-4 py-2 border border-[#E5E7EB] text-xs font-semibold rounded-lg"
                >
                  সরাসরি POS টার্মিনালে যান
                </button>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCounters.map((cnt) => (
                <div key={cnt.id} className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[#172033]">{cnt.name}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {cnt.status === 'shift_active'
                          ? `ক্যাশিয়ার: ${cnt.activeCashier || '-'} · শুরু: ${formatBDT(cnt.openingCash || 0)}`
                          : 'বিক্রির জন্য প্রস্তুত'}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        cnt.status === 'shift_active'
                          ? 'bg-emerald-50 text-[#07865F]'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cnt.status === 'shift_active' ? 'শিফট চলছে' : 'খালি'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => handleStartCounterShift(cnt)}
                      className="flex-1 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                    >
                      {cnt.status === 'shift_active' ? 'বিক্রি চালিয়ে যান' : 'শিফট শুরু ও বিক্রি'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCounter(cnt)}
                      className="p-2 text-slate-400 hover:text-red-600 border border-[#E5E7EB] rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SHIFTS */}
      {tab === 'shifts' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 h-fit">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#07865F]" /> {activeShift ? 'চলমান ক্যাশ শিফট ক্লোজ করুন' : 'নতুন ক্যাশ শিফট শুরু করুন'}
            </h3>
            {activeShift ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
                  <p className="font-bold text-[#07865F]">
                    শিফট চালু আছে · {activeShift.cashierName}
                    {activeShift.counterName ? ` (${activeShift.counterName})` : ''}
                  </p>
                  <p>শুরুর ক্যাশ: <strong className="font-mono-num">{formatBDT(activeShift.openingCash)}</strong></p>
                  <p>POS ক্যাশ বিক্রি: <strong className="font-mono-num">{formatBDT(todayCashPos)}</strong></p>
                  <p>আনুমানিক ক্যাশ ড্রয়ার: <strong className="font-mono-num">{formatBDT(activeShift.openingCash + todayCashPos)}</strong></p>
                </div>
                <div>
                  <label className="block font-semibold mb-1">হাতে থাকা প্রকৃত ক্যাশ (৳)</label>
                  <input
                    type="number"
                    value={closingCash}
                    onChange={(e) => setClosingCash(e.target.value)}
                    placeholder={String(activeShift.openingCash + todayCashPos)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleCloseShift(activeShift)}
                  className="w-full py-2 bg-[#172033] text-white font-semibold rounded-lg"
                >
                  শিফট ক্লোজ করুন
                </button>
              </div>
            ) : (
              <form onSubmit={handleOpenShift} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">ক্যাশ বাক্সে শুরুর টাকা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">নোট (ঐচ্ছিক)</label>
                  <input
                    value={shiftNote}
                    onChange={(e) => setShiftNote(e.target.value)}
                    placeholder="যেমন: সকালের শিফট"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <button type="submit" className="w-full py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  শিফট শুরু করুন
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden relative">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShiftSubTab('all')}
                  className={`px-3 py-1 rounded-lg font-semibold ${
                    shiftSubTab === 'all' ? 'bg-emerald-50 text-[#07865F]' : 'text-slate-600'
                  }`}
                >
                  সব ({shifts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShiftSubTab('mismatch')}
                  className={`px-3 py-1 rounded-lg font-semibold ${
                    shiftSubTab === 'mismatch' ? 'bg-red-50 text-red-600' : 'text-slate-600'
                  }`}
                >
                  গরমিল আছে
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShiftFilterOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
                >
                  <Filter className="w-3.5 h-3.5" /> ফিল্টার
                </button>
                <button
                  type="button"
                  onClick={() => setShiftColOpen(!shiftColOpen)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
                >
                  <Columns3 className="w-3.5 h-3.5" /> কলাম
                </button>
              </div>
              {shiftColOpen && (
                <div className="absolute right-4 top-12 z-20 w-44 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-3 space-y-2 text-xs">
                  <p className="font-bold">কলাম দেখান</p>
                  {(
                    [
                      ['date', 'তারিখ'],
                      ['counter', 'কাউন্টার'],
                      ['cashier', 'ক্যাশিয়ার'],
                      ['opening', 'শুরুর টাকা'],
                      ['expected', 'প্রত্যাশিত'],
                      ['closing', 'ক্লোজিং টাকা'],
                      ['diff', 'পার্থক্য'],
                      ['status', 'স্ট্যাটাস'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shiftCols[k]}
                        onChange={(e) => setShiftCols((p) => ({ ...p, [k]: e.target.checked }))}
                        className="accent-[#07865F]"
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                  <tr>
                    {shiftCols.date && <th className="py-3 px-4 font-semibold">তারিখ</th>}
                    {shiftCols.counter && <th className="py-3 px-3 font-semibold">কাউন্টার</th>}
                    {shiftCols.cashier && <th className="py-3 px-3 font-semibold">ক্যাশিয়ার</th>}
                    {shiftCols.opening && <th className="py-3 px-3 font-semibold">শুরু</th>}
                    {shiftCols.expected && <th className="py-3 px-3 font-semibold">হিসাব</th>}
                    {shiftCols.closing && <th className="py-3 px-3 font-semibold">ক্লোজিং</th>}
                    {shiftCols.diff && <th className="py-3 px-3 font-semibold">পার্থক্য</th>}
                    {shiftCols.status && <th className="py-3 px-4 font-semibold text-right">স্ট্যাটাস</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredShifts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">কোনো ক্যাশ শিফট পাওয়া যায়নি</td>
                    </tr>
                  ) : (
                    filteredShifts.map((s) => {
                      const diff =
                        s.closingCash !== undefined && s.expectedCash !== undefined
                          ? s.closingCash - s.expectedCash
                          : null;
                      return (
                        <tr key={s.id}>
                          {shiftCols.date && <td className="py-2.5 px-4 font-mono-num text-slate-500">{formatDateBD(s.createdAt)}</td>}
                          {shiftCols.counter && <td className="py-2.5 px-3">{s.counterName || 'মূল কাউন্টার'}</td>}
                          {shiftCols.cashier && <td className="py-2.5 px-3 font-semibold">{s.cashierName}</td>}
                          {shiftCols.opening && <td className="py-2.5 px-3 font-mono-num">{formatBDT(s.openingCash)}</td>}
                          {shiftCols.expected && (
                            <td className="py-2.5 px-3 font-mono-num">
                              {s.expectedCash !== undefined ? formatBDT(s.expectedCash) : '-'}
                            </td>
                          )}
                          {shiftCols.closing && (
                            <td className="py-2.5 px-3 font-mono-num font-bold">
                              {s.closingCash !== undefined ? formatBDT(s.closingCash) : '-'}
                            </td>
                          )}
                          {shiftCols.diff && (
                            <td className={`py-2.5 px-3 font-mono-num font-bold ${diff && diff !== 0 ? 'text-red-600' : 'text-[#07865F]'}`}>
                              {diff !== null ? formatBDT(diff) : '-'}
                            </td>
                          )}
                          {shiftCols.status && (
                            <td className="py-2.5 px-4 text-right">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  s.status === 'open' ? 'bg-emerald-50 text-[#07865F]' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {s.status === 'open' ? 'চলমান' : 'ক্লোজড'}
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: TERMINAL */}
      {tab === 'terminal' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="প্রোডাক্টের নাম, SKU বা বারকোড স্ক্যান করুন..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                />
              </div>
              {activeCounter && (
                <span className="px-2.5 py-1.5 bg-emerald-50 text-[#07865F] text-xs font-bold rounded-lg shrink-0">
                  {activeCounter.name}
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
              {filteredProducts.length === 0 ? (
                <div className="col-span-full bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-xs text-slate-400">
                  স্টকে কোনো প্রোডাক্ট নেই
                </div>
              ) : (
                filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addItem(p.id)}
                    className="bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-xl p-3 text-left transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#172033] line-clamp-2">{p.name}</p>
                      <p className="text-[11px] font-mono-num text-slate-400 mt-0.5">{p.sku}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="font-mono-num font-bold text-[#07865F]">{formatBDT(p.sellingPrice)}</span>
                      <span className="text-[11px] font-mono-num text-slate-500">স্টক: {p.stockQty}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-4 h-fit sticky top-20">
            <h3 className="text-sm font-bold flex items-center gap-2 pb-2 border-b border-[#E5E7EB]">
              <Store className="w-4 h-4 text-[#07865F]" /> বর্তমান বিল ({cart.length}টি আইটেম)
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="কাস্টমারের নাম"
                className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg"
              />
              <input
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="মোবাইল (ঐচ্ছিক)"
                className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
              />
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-[#E5E7EB] text-xs">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-slate-400">বাম দিক থেকে প্রোডাক্ট ক্লিক করে যোগ করুন</p>
              ) : (
                cart.map((item) => (
                  <div key={item.productId} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{item.name}</p>
                      <p className="text-[11px] font-mono-num text-slate-500">{formatBDT(item.unitPrice)} x {item.quantity}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, -1)}
                        className="p-1 border border-[#E5E7EB] rounded"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono-num font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, 1)}
                        className="p-1 border border-[#E5E7EB] rounded"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((x) => x.productId !== item.productId))}
                        className="p-1 text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#E5E7EB]">
              <div>
                <label className="text-[11px] text-slate-500">ডিসকাউন্ট (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">ভ্যাট / ট্যাক্স (%)</label>
                <input
                  type="number"
                  min="0"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[11px] text-slate-500">পেমেন্ট মাধ্যম</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PosSale['paymentMethod'])}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="cash">নগদ (Cash)</option>
                  <option value="bkash">বিকাশ (bKash)</option>
                  <option value="nagad">নগদ (Nagad)</option>
                  <option value="due">বাকি (Due)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500">জমা টাকা (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder={String(total)}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 space-y-1 text-xs">
              <div className="flex justify-between">
                <span>সাবটোটাল</span>
                <span className="font-mono-num">{formatBDT(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>মোট বিল</span>
                <span className="font-mono-num text-base font-bold text-[#07865F]">{formatBDT(total)}</span>
              </div>
              {dueAmount > 0 && (
                <div className="flex justify-between text-red-600 font-semibold">
                  <span>বাকি (Due)</span>
                  <span className="font-mono-num">{formatBDT(dueAmount)}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving || cart.length === 0}
              onClick={handleCompleteSale}
              className="w-full py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" /> {saving ? 'বিল হচ্ছে...' : 'বিক্রি সম্পন্ন ও রসিদ'}
            </button>
          </div>
        </div>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">ইনভয়েস</th>
                  <th className="py-3 px-3 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold">কাস্টমার</th>
                  <th className="py-3 px-3 font-semibold">মাধ্যম</th>
                  <th className="py-3 px-3 font-semibold">মোট বিল</th>
                  <th className="py-3 px-3 font-semibold">বাকি</th>
                  <th className="py-3 px-4 font-semibold text-right">রসিদ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {posSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{s.invoiceNumber}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-500">{formatDateBD(s.createdAt)}</td>
                    <td className="py-3 px-3">{s.customerName}</td>
                    <td className="py-3 px-3 uppercase">{s.paymentMethod}</td>
                    <td className="py-3 px-3 font-mono-num font-bold">{formatBDT(s.total)}</td>
                    <td className="py-3 px-3 font-mono-num text-red-600">{formatBDT(s.dueAmount)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setReceiptSale(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E5E7EB] rounded-lg"
                      >
                        <Printer className="w-3 h-3" /> প্রিন্ট
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Counter Modal */}
      {counterModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন POS কাউন্টার তৈরি করুন</h3>
              <button type="button" onClick={() => setCounterModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateCounter} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">কাউন্টারের নাম *</label>
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="যেমন: কাউন্টার-১ (গ্রাউন্ড ফ্লোর)"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">ক্যাশ টাকার খাতা</label>
                  <select
                    value={cCashAcc}
                    onChange={(e) => setCCashAcc(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">bKash খাতা</label>
                  <select
                    value={cBkashAcc}
                    onChange={(e) => setCBkashAcc(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nagad খাতা</label>
                  <select
                    value={cNagadAcc}
                    onChange={(e) => setCNagadAcc(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">কার্ড/ব্যাংক খাতা</label>
                  <select
                    value={cCardAcc}
                    onChange={(e) => setCCardAcc(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCounterModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  কাউন্টার যোগ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shift Filter Drawer */}
      {shiftFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-sm h-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">ক্যাশ শিফট ফিল্টার</h3>
              <button type="button" onClick={() => setShiftFilterOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">শিফট অবস্থা</label>
              <select
                value={shiftFilterStatus}
                onChange={(e) => setShiftFilterStatus(e.target.value as typeof shiftFilterStatus)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব</option>
                <option value="open">চলমান</option>
                <option value="closed">ক্লোজড</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setShiftFilterStatus('all');
                  setShiftFilterOpen(false);
                }}
                className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between no-print">
              <h3 className="font-bold">POS রসিদ</h3>
              <button type="button" onClick={() => setReceiptSale(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border border-dashed border-slate-300 p-4 rounded-lg space-y-2">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <p className="text-sm font-bold">{activeStore?.name}</p>
                <p className="text-[11px] text-slate-500">{activeStore?.phone}</p>
                <p className="font-mono-num font-semibold mt-1">{receiptSale.invoiceNumber}</p>
              </div>
              <div className="space-y-1">
                {receiptSale.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {it.name} x{it.quantity}
                    </span>
                    <span className="font-mono-num">{formatBDT(it.total)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between font-bold">
                  <span>সর্বমোট</span>
                  <span className="font-mono-num">{formatBDT(receiptSale.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>জমা ({receiptSale.paymentMethod})</span>
                  <span className="font-mono-num">{formatBDT(receiptSale.paidAmount)}</span>
                </div>
                {receiptSale.dueAmount > 0 && (
                  <div className="flex justify-between text-red-600 font-bold">
                    <span>বাকি</span>
                    <span className="font-mono-num">{formatBDT(receiptSale.dueAmount)}</span>
                  </div>
                )}
              </div>
              <p className="text-center text-[11px] text-slate-400 pt-2">ধন্যবাদ! আবার আসবেন।</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 bg-[#07865F] text-white font-semibold rounded-lg flex items-center justify-center gap-1.5 no-print"
            >
              <Printer className="w-4 h-4" /> রসিদ প্রিন্ট করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
