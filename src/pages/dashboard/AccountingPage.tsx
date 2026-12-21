import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calculator,
  Plus,
  Trash2,
  Download,
  TrendingUp,
  TrendingDown,
  Lock,
  X,
  Filter,
  Columns3,
  ArrowLeftRight,
  Tags,
  Upload,
  Star,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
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
import { CashAccountRecord, Order } from '../../types';
import { createSafeId, exportToCSV, formatBDT } from '../../lib/formatters';

type AccTab = 'pnl' | 'expense' | 'accounts' | 'overview' | 'order_payments' | 'income' | 'cod';

interface ExpenseCategoryItem {
  id: string;
  storeId: string;
  name: string;
  includeInPnl: boolean;
  active: boolean;
}

const DEFAULT_EXPENSE_CATEGORIES = [
  'ফেসবুক/মার্কেটিং বিজ্ঞাপন',
  'দোকান/অফিস ভাড়া',
  'কর্মচারী বেতন',
  'প্যাকেজিং ও বক্স',
  'বিদ্যুৎ ও ইন্টারনেট',
  'প্রোডাক্ট ক্রয়',
  'অন্যান্য খরচ',
];

const INCOME_CATEGORIES = ['প্রোডাক্ট বিক্রি', 'POS দোকান বিক্রি', 'পাইকারি বিক্রি', 'অন্যান্য আয়'];

const ACCOUNT_TYPES: Array<{ id: CashAccountRecord['type']; label: string }> = [
  { id: 'cash', label: 'ক্যাশ' },
  { id: 'bank', label: 'ব্যাংক' },
  { id: 'bkash', label: 'বিকাশ' },
  { id: 'nagad', label: 'নগদ' },
  { id: 'rocket', label: 'রকেট' },
  { id: 'gateway', label: 'পেমেন্ট গেটওয়ে' },
  { id: 'other', label: 'অন্যান্য' },
];

export const AccountingPage: React.FC = () => {
  const { activeStore, currentMember } = useAuth();
  const { transactions, orders, parcels, addTransaction, deleteTransaction, updateOrderFields } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewFinancials = currentMember?.canViewFinancials ?? true;

  const [tab, setTab] = useState<AccTab>('pnl');
  const [pnlRange, setPnlRange] = useState<'this_month' | 'last_month' | '30d' | 'all' | 'custom'>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Expense Tab States
  const [expenseGroupBy, setExpenseGroupBy] = useState<'date' | 'category'>('date');
  const [expenseFilterOpen, setExpenseFilterOpen] = useState(false);
  const [expFilterCat, setExpFilterCat] = useState('all');
  const [expFilterAcc, setExpFilterAcc] = useState('all');
  const [expCatModalOpen, setExpCatModalOpen] = useState(false);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryItem[]>([]);
  const [newExpCatName, setNewExpCatName] = useState('');
  const [newExpCatPnl, setNewExpCatPnl] = useState(true);

  // Add Tx Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txCat, setTxCat] = useState(DEFAULT_EXPENSE_CATEGORIES[0]);
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txDesc, setTxDesc] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txTrxId, setTxTrxId] = useState('');
  const [txReceiptUrl, setTxReceiptUrl] = useState('');

  // Cash Accounts & Transfers
  const [cashAccounts, setCashAccounts] = useState<CashAccountRecord[]>([]);
  const [accountsSubTab, setAccountsSubTab] = useState<'active' | 'all'>('active');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<CashAccountRecord['type']>('cash');
  const [accBalance, setAccBalance] = useState('0');
  const [accPrimary, setAccPrimary] = useState(false);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [trFromId, setTrFromId] = useState('');
  const [trToId, setTrToId] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trNote, setTrNote] = useState('');

  // Cashflow overview subtab
  const [cashflowTab, setCashflowTab] = useState<'account' | 'type' | 'day'>('day');

  // Order payments filter, columns, statement reconciliation
  const [opFilterOpen, setOpFilterOpen] = useState(false);
  const [opFilterMethod, setOpFilterMethod] = useState('all');
  const [opFilterStatus, setOpFilterStatus] = useState('all');
  const [opFilterKind, setOpFilterKind] = useState<'all' | 'advance' | 'due'>('all');
  const [opColOpen, setOpColOpen] = useState(false);
  const [opCols, setOpCols] = useState({
    order: true,
    customer: true,
    method: true,
    total: true,
    advance: true,
    due: true,
    trx: true,
  });
  const [stmtModalOpen, setStmtModalOpen] = useState(false);
  const [stmtRows, setStmtRows] = useState<Array<{ trxId: string; amount: number; matchedOrder?: Order }>>([]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && ['overview', 'income', 'expense', 'pnl', 'accounts', 'order_payments', 'cod'].includes(t)) {
      setTab(t as AccTab);
    }
    if (searchParams.get('action') === 'expense') {
      setTxType('expense');
      setTxCat(DEFAULT_EXPENSE_CATEGORIES[0]);
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'cash_accounts'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setCashAccounts(snap.docs.map((d) => d.data() as CashAccountRecord)),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'expense_categories'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setExpenseCategories(snap.docs.map((d) => d.data() as ExpenseCategoryItem)),
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [activeStore?.id]);

  const allExpenseCatNames = useMemo(() => {
    const custom = expenseCategories.filter((c) => c.active).map((c) => c.name);
    return Array.from(new Set([...DEFAULT_EXPENSE_CATEGORIES, ...custom]));
  }, [expenseCategories]);

  const pnlTransactions = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    return transactions.filter((t) => {
      if (!t.date) return true;
      if (pnlRange === 'all') return true;
      if (pnlRange === 'this_month') {
        const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
        return t.date.startsWith(prefix);
      }
      if (pnlRange === 'last_month') {
        const prev = new Date(y, m - 1, 1);
        const prefix = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
        return t.date.startsWith(prefix);
      }
      if (pnlRange === '30d') {
        const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        return t.date >= cutoff;
      }
      if (pnlRange === 'custom') {
        if (customFrom && t.date < customFrom) return false;
        if (customTo && t.date > customTo) return false;
      }
      return true;
    });
  }, [transactions, pnlRange, customFrom, customTo]);

  const metrics = useMemo(() => {
    const excludedCats = new Set(
      expenseCategories.filter((c) => !c.includeInPnl).map((c) => c.name)
    );
    const totalIncome = pnlTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = pnlTransactions
      .filter((t) => t.type === 'expense' && !excludedCats.has(t.category))
      .reduce((s, t) => s + t.amount, 0);
    const codSettled = pnlTransactions
      .filter((t) => t.type === 'cod_settlement')
      .reduce((s, t) => s + t.amount, 0);

    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');
    const cogs = deliveredOrders.reduce((sum, ord) => {
      const cost = (ord.items || []).reduce((c, it) => c + (it.purchasePrice || 0) * it.quantity, 0);
      return sum + cost;
    }, 0);

    const grossProfit = totalIncome - cogs;
    const netProfit = grossProfit - totalExpense;
    const courierReceivable = parcels
      .filter((p) => p.reconciliationStatus === 'pending' || p.reconciliationStatus === 'short')
      .reduce((s, p) => s + Math.max(0, p.expectedCod - p.receivedCod), 0);

    return { totalIncome, totalExpense, codSettled, cogs, grossProfit, netProfit, courierReceivable };
  }, [pnlTransactions, orders, parcels, expenseCategories]);

  const cashflowMetrics = useMemo(() => {
    const inflow = transactions
      .filter((t) => t.type === 'income' || t.type === 'cod_settlement')
      .reduce((s, t) => s + t.amount, 0);
    const outflow = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const totalBalance = cashAccounts.filter((a) => a.active !== false).reduce((s, a) => s + a.balance, 0);
    return { inflow, outflow, netCashflow: inflow - outflow, totalBalance };
  }, [transactions, cashAccounts]);

  const chartData = useMemo(() => {
    const byDate: Record<string, { date: string; আয়: number; খরচ: number }> = {};
    transactions.forEach((t) => {
      const key = t.date || new Date().toISOString().slice(0, 10);
      if (!byDate[key]) byDate[key] = { date: key.slice(5), আয়: 0, খরচ: 0 };
      if (t.type === 'income' || t.type === 'cod_settlement') byDate[key].আয় += t.amount;
      if (t.type === 'expense') byDate[key].খরচ += t.amount;
    });
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([, v]) => v);
  }, [transactions]);

  if (!canViewFinancials) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center max-w-md mx-auto mt-10">
        <Lock className="w-10 h-10 text-amber-600 mx-auto mb-3" />
        <h2 className="text-base font-bold text-[#172033]">আর্থিক তথ্য দেখার অনুমতি নেই</h2>
        <p className="text-xs text-slate-500 mt-1">
          আপনার বর্তমান টিম রোলের জন্য লাভ-ক্ষতি ও ক্রয়মূল্যের হিসাব সীমাবদ্ধ করা আছে।
        </p>
      </div>
    );
  }

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    const amount = Number(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('সঠিক টাকার পরিমাণ দিন।', 'error');
      return;
    }
    const chosenAccount = cashAccounts.find((a) => a.id === txAccountId);
    await addTransaction({
      type: txType,
      category: txCat,
      amount,
      description: txDesc.trim(),
      accountId: chosenAccount?.id,
      accountName: chosenAccount?.name,
      trxId: txTrxId.trim() || undefined,
      receiptUrl: txReceiptUrl.trim() || undefined,
      date: txDate,
    });
    if (chosenAccount) {
      const nextBal = txType === 'income' ? chosenAccount.balance + amount : chosenAccount.balance - amount;
      await updateDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', chosenAccount.id), {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });
    }
    setModalOpen(false);
    setTxAmount('');
    setTxDesc('');
    setTxTrxId('');
    setTxReceiptUrl('');
    showToast(txType === 'income' ? 'আয় রেকর্ড হয়েছে।' : 'খরচ রেকর্ড হয়েছে।', 'success');
  };

  const handleDelete = async (id: string) => {
    const ok = await confirmAction({
      title: 'লেনদেন ডিলিট করবেন?',
      message: 'এই আর্থিক এন্ট্রিটি মুছে ফেললে লাভ-ক্ষতির হিসাব আপডেট হবে।',
      confirmLabel: 'ডিলিট',
      danger: true,
    });
    if (!ok) return;
    await deleteTransaction(id);
    showToast('লেনদেন মুছে ফেলা হয়েছে।', 'info');
  };

  const handleAddCashAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !accName.trim()) return;
    if (accPrimary) {
      for (const ex of cashAccounts) {
        if (ex.isPrimary) {
          await updateDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', ex.id), {
            isPrimary: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    const id = createSafeId('acc');
    await setDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', id), {
      id,
      storeId: activeStore.id,
      name: accName.trim(),
      type: accType,
      balance: Number(accBalance) || 0,
      isPrimary: accPrimary,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setAccountModalOpen(false);
    setAccName('');
    setAccBalance('0');
    setAccPrimary(false);
    showToast('নতুন টাকার খাতা যুক্ত হয়েছে।', 'success');
  };

  const handleTransferCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !trFromId || !trToId || trFromId === trToId) {
      showToast('দুটি আলাদা খাতা নির্বাচন করুন।', 'error');
      return;
    }
    const amt = Number(trAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('সঠিক টাকার পরিমাণ দিন।', 'error');
      return;
    }
    const fromAcc = cashAccounts.find((a) => a.id === trFromId);
    const toAcc = cashAccounts.find((a) => a.id === trToId);
    if (!fromAcc || !toAcc) return;

    const tid = createSafeId('trf');
    await setDoc(doc(db, 'stores', activeStore.id, 'cash_transfers', tid), {
      id: tid,
      storeId: activeStore.id,
      fromAccountId: fromAcc.id,
      fromAccountName: fromAcc.name,
      toAccountId: toAcc.id,
      toAccountName: toAcc.name,
      amount: amt,
      note: trNote.trim(),
      date: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', fromAcc.id), {
      balance: fromAcc.balance - amt,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', toAcc.id), {
      balance: toAcc.balance + amt,
      updatedAt: serverTimestamp(),
    });

    setTransferModalOpen(false);
    setTrAmount('');
    setTrNote('');
    showToast(`${fromAcc.name} থেকে ${toAcc.name}-এ ${formatBDT(amt)} ট্রান্সফার হয়েছে!`, 'success');
  };

  const handleAddExpCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !newExpCatName.trim()) return;
    const id = createSafeId('ecat');
    await setDoc(doc(db, 'stores', activeStore.id, 'expense_categories', id), {
      id,
      storeId: activeStore.id,
      name: newExpCatName.trim(),
      includeInPnl: newExpCatPnl,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewExpCatName('');
    showToast('নতুন খরচের ধরন যুক্ত হয়েছে।', 'success');
  };

  const handleDownloadSampleStmt = () => {
    const csv = ['trx_id,amount', 'TRX998811,500', 'TRX774422,1250'].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bkash_nagad_statement_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadStatementCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rows: Array<{ trxId: string; amount: number; matchedOrder?: Order }> = [];
    lines.slice(1).forEach((line) => {
      const [trx, amtStr] = line.split(',').map((s) => s.trim());
      if (!trx) return;
      const amt = Number(amtStr) || 0;
      const matched = orders.find(
        (o) =>
          (o.paidTrxId && o.paidTrxId.toLowerCase() === trx.toLowerCase()) ||
          (o.advancePaid === 0 && o.totalAmount === amt)
      );
      rows.push({ trxId: trx, amount: amt, matchedOrder: matched });
    });
    setStmtRows(rows);
  };

  const handleConfirmStatementMatch = async () => {
    let matchedCount = 0;
    for (const r of stmtRows) {
      if (!r.matchedOrder) continue;
      await updateOrderFields(r.matchedOrder.id, {
        paidTrxId: r.trxId,
        advancePaid: Math.max(r.matchedOrder.advancePaid || 0, r.amount),
      });
      matchedCount++;
    }
    setStmtRows([]);
    setStmtModalOpen(false);
    showToast(`${matchedCount}টি অর্ডারের স্টেটমেন্ট মিলেছে ও আপডেট হয়েছে!`, 'success');
  };

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (tab === 'income') return t.type === 'income';
      if (tab === 'expense') {
        if (t.type !== 'expense') return false;
        if (expFilterCat !== 'all' && t.category !== expFilterCat) return false;
        if (expFilterAcc !== 'all' && (t.accountId || '') !== expFilterAcc) return false;
        return true;
      }
      if (tab === 'cod') return t.type === 'cod_settlement';
      return true;
    });
  }, [transactions, tab, expFilterCat, expFilterAcc]);

  const expenseGroupedByCat = useMemo(() => {
    const map: Record<string, { category: string; count: number; total: number }> = {};
    filteredTx.forEach((t) => {
      if (!map[t.category]) map[t.category] = { category: t.category, count: 0, total: 0 };
      map[t.category].count += 1;
      map[t.category].total += t.amount;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [filteredTx]);

  const filteredOrderPayments = useMemo(() => {
    return orders.filter((o) => {
      if (opFilterMethod !== 'all' && (o.paymentMethod || 'cod') !== opFilterMethod) return false;
      if (opFilterStatus !== 'all' && o.status !== opFilterStatus) return false;
      if (opFilterKind === 'advance' && (o.advancePaid || 0) <= 0) return false;
      if (opFilterKind === 'due' && Math.max(0, o.totalAmount - (o.advancePaid || 0)) <= 0) return false;
      return true;
    });
  }, [orders, opFilterMethod, opFilterStatus, opFilterKind]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">টাকার হিসাব ও লাভ-ক্ষতি</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            বিক্রি - ক্রয়মূল্য - ব্যবসার খরচ = প্রকৃত লাভ (Net Profit)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportToCSV(
                'accounting_ledger',
                ['তারিখ', 'ধরন', 'খাত', 'বিবরণ', 'টাকা'],
                filteredTx.map((t) => [t.date, t.type, t.category, t.description || '', t.amount])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> এক্সপোর্ট
          </button>
          <button
            type="button"
            onClick={() => {
              setTxType('income');
              setTxCat(INCOME_CATEGORIES[0]);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-[#07865F] text-[#07865F] text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> আয় যোগ
          </button>
          <button
            type="button"
            onClick={() => {
              setTxType('expense');
              setTxCat(allExpenseCatNames[0]);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> খরচ যোগ করুন
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['pnl', 'লাভ-ক্ষতি বিবরণী'],
            ['expense', 'খরচ'],
            ['accounts', `টাকার খাতা (${cashAccounts.length})`],
            ['overview', 'টাকা আসা-যাওয়া'],
            ['order_payments', 'অর্ডারের পেমেন্ট'],
            ['income', 'আয়ের খাতা'],
            ['cod', 'কুরিয়ার COD'],
          ] as [AccTab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              tab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: PNL */}
      {tab === 'pnl' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['this_month', 'এই মাস'],
                  ['last_month', 'গত মাস'],
                  ['30d', 'গত ৩০ দিন'],
                  ['all', 'সব সময়'],
                  ['custom', 'কাস্টম'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPnlRange(k)}
                  className={`px-3 py-1.5 rounded-lg font-semibold ${
                    pnlRange === k ? 'bg-emerald-50 text-[#07865F]' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {pnlRange === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-2.5 py-1 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
                <span>থেকে</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="px-2.5 py-1 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-[#07865F]" /> বিক্রি
              </p>
              <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">{formatBDT(metrics.totalIncome)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <TrendingDown className="w-3.5 h-3.5 text-red-600" /> মোট খরচ
              </p>
              <p className="text-2xl font-bold font-mono-num text-red-600 mt-1">{formatBDT(metrics.totalExpense)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">লাভ (Net Profit)</p>
              <p
                className={`text-2xl font-bold font-mono-num mt-1 ${
                  metrics.netProfit >= 0 ? 'text-[#07865F]' : 'text-red-600'
                }`}
              >
                {formatBDT(metrics.netProfit)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">কুরিয়ার থেকে আসবে</p>
              <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">
                {formatBDT(metrics.courierReceivable)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 max-w-2xl space-y-3 text-xs">
            <h3 className="text-sm font-bold pb-2 border-b border-[#E5E7EB]">লাভ-ক্ষতির বিবরণী (Profit & Loss)</h3>
            <div className="flex justify-between py-1">
              <span>মোট বিক্রয় আয় (ডেলিভারি + POS + অন্যান্য)</span>
              <span className="font-mono-num font-bold text-[#07865F]">{formatBDT(metrics.totalIncome)}</span>
            </div>
            <div className="flex justify-between py-1 text-slate-600">
              <span>বাদ: বিক্রিত প্রোডাক্টের ক্রয়মূল্য (COGS)</span>
              <span className="font-mono-num">(-) {formatBDT(metrics.cogs)}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-[#E5E7EB] font-bold">
              <span>মোট গ্রস লাভ (Gross Profit)</span>
              <span className="font-mono-num">{formatBDT(metrics.grossProfit)}</span>
            </div>
            <div className="flex justify-between py-1 text-red-600">
              <span>বাদ: বিজ্ঞাপন, বেতন ও ব্যবসার খরচ</span>
              <span className="font-mono-num">(-) {formatBDT(metrics.totalExpense)}</span>
            </div>
            <div className="flex justify-between py-3 border-t-2 border-[#172033] text-sm font-bold">
              <span>প্রকৃত নিট লাভ (Net Profit)</span>
              <span className={`font-mono-num ${metrics.netProfit >= 0 ? 'text-[#07865F]' : 'text-red-600'}`}>
                {formatBDT(metrics.netProfit)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CASHFLOW OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">মোট জমা (Inflow)</p>
              <p className="text-xl font-bold font-mono-num text-[#07865F] mt-1">{formatBDT(cashflowMetrics.inflow)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">মোট উত্তোলন/খরচ (Outflow)</p>
              <p className="text-xl font-bold font-mono-num text-red-600 mt-1">{formatBDT(cashflowMetrics.outflow)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">নিট ক্যাশফ্লো</p>
              <p className="text-xl font-bold font-mono-num mt-1">{formatBDT(cashflowMetrics.netCashflow)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">সব খাতায় মোট ব্যালেন্স</p>
              <p className="text-xl font-bold font-mono-num text-[#07865F] mt-1">
                {formatBDT(cashflowMetrics.totalBalance)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold">টাকা আসা-যাওয়া বিশ্লেষণ</h3>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                {(
                  [
                    ['account', 'খাতা অনুযায়ী'],
                    ['type', 'ধরন অনুযায়ী'],
                    ['day', 'দিন অনুযায়ী'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCashflowTab(k)}
                    className={`px-3 py-1 rounded font-semibold ${
                      cashflowTab === k ? 'bg-white text-[#07865F] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {cashflowTab === 'day' && (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="আয়" fill="#07865F" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="খরচ" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {cashflowTab === 'account' && (
              <div className="divide-y divide-[#E5E7EB] text-xs">
                {cashAccounts.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">কোনো টাকার খাতা যোগ করা হয়নি</p>
                ) : (
                  cashAccounts.map((acc) => (
                    <div key={acc.id} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-[#172033]">{acc.name}</p>
                        <p className="text-slate-400">
                          {ACCOUNT_TYPES.find((t) => t.id === acc.type)?.label || acc.type}
                        </p>
                      </div>
                      <span className="font-mono-num font-bold text-[#07865F]">{formatBDT(acc.balance)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {cashflowTab === 'type' && (
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-4 border border-[#E5E7EB] rounded-lg">
                  <p className="text-slate-500">আয় (Income)</p>
                  <p className="text-lg font-bold font-mono-num text-[#07865F] mt-1">{formatBDT(metrics.totalIncome)}</p>
                </div>
                <div className="p-4 border border-[#E5E7EB] rounded-lg">
                  <p className="text-slate-500">কুরিয়ার COD সেটেলমেন্ট</p>
                  <p className="text-lg font-bold font-mono-num text-blue-600 mt-1">{formatBDT(metrics.codSettled)}</p>
                </div>
                <div className="p-4 border border-[#E5E7EB] rounded-lg">
                  <p className="text-slate-500">খরচ (Expense)</p>
                  <p className="text-lg font-bold font-mono-num text-red-600 mt-1">{formatBDT(metrics.totalExpense)}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: CASH ACCOUNTS */}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  ['active', 'অ্যাক্টিভ খাতা'],
                  ['all', 'সব খাতা'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAccountsSubTab(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    accountsSubTab === k ? 'bg-[#172033] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTransferModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:bg-slate-50"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#07865F]" /> + টাকা ট্রান্সফার
              </button>
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" /> + নতুন খাতা
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex justify-between items-center">
              <h3 className="text-sm font-bold">টাকার খাতা (Cash, Bank, bKash, Nagad, Rocket)</h3>
              <span className="text-xs font-mono-num font-bold text-[#07865F]">
                মোট ব্যালেন্স: {formatBDT(cashflowMetrics.totalBalance)}
              </span>
            </div>
            <div className="divide-y divide-[#E5E7EB] text-xs">
              {cashAccounts.filter((a) => accountsSubTab === 'all' || a.active !== false).length === 0 ? (
                <p className="py-10 text-center text-slate-400">কোনো টাকার খাতা যোগ করা হয়নি</p>
              ) : (
                cashAccounts
                  .filter((a) => accountsSubTab === 'all' || a.active !== false)
                  .map((a) => (
                    <div key={a.id} className="p-4 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-[#172033]">{a.name}</p>
                          {a.isPrimary && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-[#07865F] rounded text-[10px] font-bold">
                              <Star className="w-2.5 h-2.5 fill-current" /> মূল খাতা
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-0.5">
                          {ACCOUNT_TYPES.find((t) => t.id === a.type)?.label || a.type}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-bold text-[#07865F] text-sm">{formatBDT(a.balance)}</span>
                        <button
                          type="button"
                          onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'cash_accounts', a.id))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: ORDER PAYMENTS */}
      {tab === 'order_payments' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 relative">
            <h3 className="text-sm font-bold px-2">অর্ডার অনুযায়ী অগ্রিম ও বাকি পেমেন্ট</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpFilterOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                <Filter className="w-3.5 h-3.5" /> ফিল্টার
              </button>
              <button
                type="button"
                onClick={() => setOpColOpen(!opColOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                <Columns3 className="w-3.5 h-3.5" /> কলাম
              </button>
              <button
                type="button"
                onClick={() => setStmtModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#07865F] text-white rounded-lg text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" /> + স্টেটমেন্ট মেলান
              </button>
            </div>
            {opColOpen && (
              <div className="absolute right-3 top-14 z-20 w-44 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-3 space-y-2 text-xs">
                <p className="font-bold">কলাম দেখান</p>
                {(
                  [
                    ['order', 'অর্ডার'],
                    ['customer', 'কাস্টমার'],
                    ['method', 'মাধ্যম'],
                    ['total', 'মোট বিল'],
                    ['advance', 'অগ্রিম'],
                    ['due', 'COD বাকি'],
                    ['trx', 'TrxID'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={opCols[k]}
                      onChange={(e) => setOpCols((p) => ({ ...p, [k]: e.target.checked }))}
                      className="accent-[#07865F]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                  <tr>
                    {opCols.order && <th className="py-3 px-4 font-semibold">অর্ডার</th>}
                    {opCols.customer && <th className="py-3 px-3 font-semibold">কাস্টমার</th>}
                    {opCols.method && <th className="py-3 px-3 font-semibold">মাধ্যম</th>}
                    {opCols.trx && <th className="py-3 px-3 font-semibold">TrxID</th>}
                    {opCols.total && <th className="py-3 px-3 font-semibold">মোট বিল</th>}
                    {opCols.advance && <th className="py-3 px-3 font-semibold">অগ্রিম</th>}
                    {opCols.due && <th className="py-3 px-4 font-semibold text-right">COD বাকি</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredOrderPayments.slice(0, 60).map((o) => (
                    <tr key={o.id}>
                      {opCols.order && (
                        <td className="py-2.5 px-4 font-mono-num font-bold text-[#07865F]">{o.orderNumber}</td>
                      )}
                      {opCols.customer && <td className="py-2.5 px-3">{o.customerName}</td>}
                      {opCols.method && <td className="py-2.5 px-3 uppercase">{o.paymentMethod || 'cod'}</td>}
                      {opCols.trx && <td className="py-2.5 px-3 font-mono-num text-slate-500">{o.paidTrxId || '-'}</td>}
                      {opCols.total && (
                        <td className="py-2.5 px-3 font-mono-num font-semibold">{formatBDT(o.totalAmount)}</td>
                      )}
                      {opCols.advance && (
                        <td className="py-2.5 px-3 font-mono-num text-[#07865F]">{formatBDT(o.advancePaid || 0)}</td>
                      )}
                      {opCols.due && (
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                          {formatBDT(Math.max(0, o.totalAmount - (o.advancePaid || 0)))}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* EXPENSE TOOLBAR */}
      {tab === 'expense' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setExpenseGroupBy('date')}
              className={`px-3 py-1 rounded font-semibold ${
                expenseGroupBy === 'date' ? 'bg-white text-[#07865F] shadow-sm' : 'text-slate-600'
              }`}
            >
              তারিখ অনুযায়ী
            </button>
            <button
              type="button"
              onClick={() => setExpenseGroupBy('category')}
              className={`px-3 py-1 rounded font-semibold ${
                expenseGroupBy === 'category' ? 'bg-white text-[#07865F] shadow-sm' : 'text-slate-600'
              }`}
            >
              ক্যাটাগরি অনুযায়ী
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExpenseFilterOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
            >
              <Filter className="w-3.5 h-3.5" /> ফিল্টার
            </button>
            <button
              type="button"
              onClick={() => setExpCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
            >
              <Tags className="w-3.5 h-3.5 text-[#07865F]" /> খরচের ধরনগুলো
            </button>
          </div>
        </div>
      )}

      {/* EXPENSE GROUPED BY CATEGORY */}
      {tab === 'expense' && expenseGroupBy === 'category' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">খরচের খাত</th>
                <th className="py-3 px-4 font-semibold">এন্ট্রি সংখ্যা</th>
                <th className="py-3 px-4 font-semibold text-right">মোট খরচ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {expenseGroupedByCat.map((g) => (
                <tr key={g.category}>
                  <td className="py-3 px-4 font-bold">{g.category}</td>
                  <td className="py-3 px-4 font-mono-num">{g.count}টি</td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold text-red-600">{formatBDT(g.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* LEDGER TABLE */}
      {(tab === 'income' || tab === 'cod' || (tab === 'expense' && expenseGroupBy === 'date')) && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold">ধরন</th>
                  <th className="py-3 px-3 font-semibold">খাত ও খাতা</th>
                  <th className="py-3 px-3 font-semibold">বিবরণ / TrxID</th>
                  <th className="py-3 px-3 font-semibold">পরিমাণ</th>
                  <th className="py-3 px-4 font-semibold text-right">মুছুন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      <Calculator className="w-7 h-7 mx-auto mb-1 opacity-40" />
                      কোনো লেনদেন পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{t.date}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            t.type === 'income'
                              ? 'bg-emerald-50 text-[#07865F]'
                              : t.type === 'expense'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {t.type === 'income' ? 'আয়' : t.type === 'expense' ? 'খরচ' : 'COD সেটেলমেন্ট'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold">{t.category}</p>
                        {t.accountName && <p className="text-[11px] text-slate-400">{t.accountName}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        <p>{t.description || '-'}</p>
                        {t.trxId && <p className="font-mono-num text-[11px]">TrxID: {t.trxId}</p>}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono-num font-bold ${
                          t.type === 'expense' ? 'text-red-600' : 'text-[#07865F]'
                        }`}
                      >
                        {t.type === 'expense' ? '-' : '+'}
                        {formatBDT(t.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">
                {txType === 'income' ? 'নতুন আয় যোগ করুন' : 'নতুন খরচ যোগ করুন'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveTx} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">খাত নির্বাচন করুন</label>
                  <select
                    value={txCat}
                    onChange={(e) => setTxCat(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {(txType === 'income' ? INCOME_CATEGORIES : allExpenseCatNames).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">টাকার খাতা</label>
                  <select
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন ছাড়া</option>
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatBDT(a.balance)})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">টাকার পরিমাণ (৳) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">তারিখ</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">TrxID (ঐচ্ছিক)</label>
                  <input
                    value={txTrxId}
                    onChange={(e) => setTxTrxId(e.target.value)}
                    placeholder="যেমন: BKA98765"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">রসিদ লিংক (ঐচ্ছিক)</label>
                  <input
                    value={txReceiptUrl}
                    onChange={(e) => setTxReceiptUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">বিবরণ / নোট</label>
                <input
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="যেমন: আজকের ফেসবুক বুস্ট বিল"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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

      {/* New Cash Account Modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন টাকার খাতা যোগ করুন</h3>
              <button type="button" onClick={() => setAccountModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddCashAccount} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">খাতার নাম *</label>
                <input
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="যেমন: মূল ক্যাশ বাক্স, বিকাশ মার্চেন্ট"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">খাতার ধরন</label>
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as CashAccountRecord['type'])}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">শুরুর টাকা (৳)</label>
                  <input
                    type="number"
                    value={accBalance}
                    onChange={(e) => setAccBalance(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg cursor-pointer">
                <span className="font-semibold">মূল খাতা বানান (Primary Account)</span>
                <input
                  type="checkbox"
                  checked={accPrimary}
                  onChange={(e) => setAccPrimary(e.target.checked)}
                  className="accent-[#07865F]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAccountModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  খাতা যোগ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cash Transfer Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">এক খাতা থেকে অন্য খাতায় টাকা ট্রান্সফার</h3>
              <button type="button" onClick={() => setTransferModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleTransferCash} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">যে খাতা থেকে যাবে *</label>
                <select
                  required
                  value={trFromId}
                  onChange={(e) => setTrFromId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">নির্বাচন করুন</option>
                  {cashAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({formatBDT(a.balance)})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">যে খাতায় ঢুকবে *</label>
                <select
                  required
                  value={trToId}
                  onChange={(e) => setTrToId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">নির্বাচন করুন</option>
                  {cashAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({formatBDT(a.balance)})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">টাকার পরিমাণ (৳) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={trAmount}
                  onChange={(e) => setTrAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">নোট</label>
                <input
                  value={trNote}
                  onChange={(e) => setTrNote(e.target.value)}
                  placeholder="যেমন: বিকাশ থেকে ক্যাশে উত্তোলন"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTransferModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  ট্রান্সফার করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expense Categories Manager Modal */}
      {expCatModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">খরচের ধরনসমূহ পরিচালনা</h3>
              <button type="button" onClick={() => setExpCatModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddExpCategory} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  required
                  value={newExpCatName}
                  onChange={(e) => setNewExpCatName(e.target.value)}
                  placeholder="নতুন খরচের ধরন (যেমন: রাইডার টিফিন)"
                  className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
                <button type="submit" className="px-3 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  যোগ করুন
                </button>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newExpCatPnl}
                  onChange={(e) => setNewExpCatPnl(e.target.checked)}
                  className="accent-[#07865F]"
                />
                <span>লাভ-ক্ষতিতে ধরা হবে (Include in P&L)</span>
              </label>
            </form>
            <div className="max-h-60 overflow-y-auto divide-y divide-[#E5E7EB]">
              {expenseCategories.length === 0 ? (
                <p className="py-4 text-center text-slate-400">কাস্টম ধরন যোগ করা হয়নি (ডিফল্টগুলো চালু আছে)</p>
              ) : (
                expenseCategories.map((cat) => (
                  <div key={cat.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-semibold">{cat.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {cat.includeInPnl ? 'লাভ-ক্ষতিতে গণ্য হবে' : 'লাভ-ক্ষতি থেকে বাদ'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'expense_categories', cat.id))
                      }
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Expense Filter Drawer */}
      {expenseFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-sm h-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">খরচ ফিল্টার</h3>
              <button type="button" onClick={() => setExpenseFilterOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">ক্যাটাগরি</label>
              <select
                value={expFilterCat}
                onChange={(e) => setExpFilterCat(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব ক্যাটাগরি</option>
                {allExpenseCatNames.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">টাকার খাতা</label>
              <select
                value={expFilterAcc}
                onChange={(e) => setExpFilterAcc(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব খাতা</option>
                {cashAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setExpFilterCat('all');
                  setExpFilterAcc('all');
                }}
                className="px-3 py-2 text-slate-600 font-semibold"
              >
                রিসেট
              </button>
              <button
                type="button"
                onClick={() => setExpenseFilterOpen(false)}
                className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Payments Filter Drawer */}
      {opFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-sm h-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">অর্ডারের পেমেন্ট ফিল্টার</h3>
              <button type="button" onClick={() => setOpFilterOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">পেমেন্ট মাধ্যম</label>
              <select
                value={opFilterMethod}
                onChange={(e) => setOpFilterMethod(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব মাধ্যম</option>
                <option value="cod">COD</option>
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">অর্ডার স্ট্যাটাস</label>
              <select
                value={opFilterStatus}
                onChange={(e) => setOpFilterStatus(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Delivered">Delivered</option>
                <option value="Returned">Returned</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">ধরন</label>
              <select
                value={opFilterKind}
                onChange={(e) => setOpFilterKind(e.target.value as typeof opFilterKind)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব</option>
                <option value="advance">অগ্রিম পাওয়া</option>
                <option value="due">COD বাকি</option>
              </select>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setOpFilterMethod('all');
                  setOpFilterStatus('all');
                  setOpFilterKind('all');
                }}
                className="px-3 py-2 text-slate-600 font-semibold"
              >
                রিসেট
              </button>
              <button
                type="button"
                onClick={() => setOpFilterOpen(false)}
                className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Statement Reconciliation Modal */}
      {stmtModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">bKash / Nagad / Rocket স্টেটমেন্ট মেলান</h3>
              <button type="button" onClick={() => setStmtModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-slate-600">CSV ফাইল আপলোড করে TrxID ও টাকা অনুযায়ী স্বয়ংক্রিয় মেলান</p>
              <button
                type="button"
                onClick={handleDownloadSampleStmt}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E5E7EB] rounded font-semibold"
              >
                <Download className="w-3 h-3 text-[#07865F]" /> নমুনা ফাইল নামান
              </button>
            </div>
            <input
              type="file"
              accept=".csv"
              onChange={handleUploadStatementCsv}
              className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-[#07865F] file:font-semibold"
            />
            {stmtRows.length > 0 && (
              <div className="max-h-56 overflow-y-auto border border-[#E5E7EB] rounded-lg">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                    <tr>
                      <th className="py-2 px-3">TrxID</th>
                      <th className="py-2 px-3">টাকা</th>
                      <th className="py-2 px-3">অর্ডার ম্যাচ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {stmtRows.map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono-num font-bold">{r.trxId}</td>
                        <td className="py-2 px-3 font-mono-num">{formatBDT(r.amount)}</td>
                        <td className="py-2 px-3">
                          {r.matchedOrder ? (
                            <span className="text-[#07865F] font-semibold">{r.matchedOrder.orderNumber}</span>
                          ) : (
                            <span className="text-red-500">মিল পাওয়া যায়নি</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStmtModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                বন্ধ করুন
              </button>
              {stmtRows.some((r) => r.matchedOrder) && (
                <button
                  type="button"
                  onClick={handleConfirmStatementMatch}
                  className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
                >
                  মিলিয়ে আপডেট করুন
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
