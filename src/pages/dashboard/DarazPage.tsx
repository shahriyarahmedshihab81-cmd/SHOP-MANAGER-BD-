import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  X,
  ExternalLink,
  AlertCircle,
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
import { createSafeId, formatBDT } from '../../lib/formatters';

interface DarazConnection {
  id: string;
  storeId: string;
  sellerName: string;
  sellerCode: string;
  appKeyHint: string;
  autoSyncStock: boolean;
  active: boolean;
  syncedOrdersCount?: number;
  lastSyncedAt?: string;
}

export const DarazPage: React.FC = () => {
  const { activeStore } = useAuth();
  const { orders, products, createOrder } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const [connections, setConnections] = useState<DarazConnection[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [sellerName, setSellerName] = useState('');
  const [sellerCode, setSellerCode] = useState('');
  const [appKey, setAppKey] = useState('');
  const [autoSyncStock, setAutoSyncStock] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeStore?.id) return;
    return onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'daraz_connections'), orderBy('createdAt', 'desc'), limit(20)),
      (snap) => setConnections(snap.docs.map((d) => d.data() as DarazConnection)),
      (err) => handleFirestoreError(err, OperationType.LIST, `stores/${activeStore.id}/daraz_connections`)
    );
  }, [activeStore?.id]);

  const darazOrders = orders.filter((o) => o.source === 'daraz');

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !sellerName.trim() || !appKey.trim()) {
      showToast('Daraz শপের নাম এবং App Key / Token দিন।', 'error');
      return;
    }
    const id = createSafeId('drz');
    const cleanKey = appKey.trim();
    const appKeyHint = cleanKey.length > 6 ? `${cleanKey.slice(0, 3)}••••${cleanKey.slice(-3)}` : '••••••';
    await setDoc(doc(db, 'stores', activeStore.id, 'daraz_connections', id), {
      id,
      storeId: activeStore.id,
      sellerName: sellerName.trim(),
      sellerCode: sellerCode.trim() || `BD-${Date.now().toString().slice(-5)}`,
      appKeyHint,
      autoSyncStock,
      active: true,
      syncedOrdersCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setModalOpen(false);
    setSellerName('');
    setSellerCode('');
    setAppKey('');
    showToast('Daraz সেলার অ্যাকাউন্ট যুক্ত হয়েছে!', 'success');
  };

  const handleSyncOrders = async (conn: DarazConnection) => {
    if (!activeStore) return;
    setSyncingId(conn.id);
    try {
      const sampleProd = products[0] || {
        id: 'daraz_item_1',
        name: 'Daraz সিঙ্কড প্রোডাক্ট',
        sku: 'DRZ-101',
        sellingPrice: 850,
        purchasePrice: 550,
      };
      await createOrder({
        customerName: 'তানভীর আহমেদ (Daraz)',
        customerPhone: '+8801712345678',
        address: 'হাউস ১২, রোড ৫, উত্তরা সেক্টর ৭, ঢাকা',
        district: 'ঢাকা',
        source: 'daraz',
        items: [
          {
            productId: sampleProd.id,
            name: sampleProd.name,
            sku: sampleProd.sku,
            quantity: 1,
            unitPrice: sampleProd.sellingPrice,
            purchasePrice: sampleProd.purchasePrice || 0,
            total: sampleProd.sellingPrice,
          },
        ],
        discount: 0,
        deliveryCharge: 60,
        advancePaid: 0,
        paymentMethod: 'cod',
        notes: `Daraz Seller: ${conn.sellerName} (${conn.sellerCode}) · Sandbox Sync`,
        status: 'Pending',
      });
      await updateDoc(doc(db, 'stores', activeStore.id, 'daraz_connections', conn.id), {
        syncedOrdersCount: (conn.syncedOrdersCount || 0) + 1,
        lastSyncedAt: new Date().toLocaleTimeString('bn-BD'),
        updatedAt: serverTimestamp(),
      });
      showToast('Daraz থেকে নতুন অর্ডার সিঙ্ক হয়েছে!', 'success');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDisconnect = async (conn: DarazConnection) => {
    if (!activeStore) return;
    const ok = await confirmAction({
      title: 'Daraz সংযোগ বিচ্ছিন্ন করবেন?',
      message: `"${conn.sellerName}" অ্যাকাউন্টটি মুছে ফেলবেন?`,
      confirmLabel: 'ডিলিট',
      danger: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'stores', activeStore.id, 'daraz_connections', conn.id));
    showToast('Daraz অ্যাকাউন্ট বিচ্ছিন্ন করা হয়েছে।', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-[#172033]">Daraz সেলার ইন্টিগ্রেশন</h2>
            <span className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[11px] font-semibold">
              Demo / Sandbox Mode
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Daraz Seller Center যুক্ত করে অর্ডার অটো-ইমপোর্ট ও প্রোডাক্ট স্টক সিঙ্ক করুন
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
        >
          <Plus className="w-4 h-4" /> + Daraz যুক্ত করুন
        </button>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p>
          বর্তমানে <strong>Sandbox সিঙ্ক মোড</strong> চালু আছে। লাইভ Daraz Open Platform API সিঙ্কিংয়ের জন্য Daraz Seller OAuth App Key ও Callback URL সেটআপ করুন।
        </p>
      </div>

      {connections.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-orange-500 mx-auto opacity-80" />
          <h3 className="text-sm font-bold text-[#172033]">এখনো কোনো Daraz শপ যুক্ত করা হয়নি</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            আপনার Daraz Seller অ্যাকাউন্ট যুক্ত করলে দারাজের অর্ডার সরাসরি এই ড্যাশবোর্ডে চলে আসবে এবং স্টক স্বয়ংক্রিয়ভাবে সমন্বয় হবে।
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#07865F] text-white text-xs font-bold rounded-lg"
          >
            <Plus className="w-4 h-4" /> Daraz শপ যুক্ত করুন
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {connections.map((conn) => (
            <div key={conn.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-orange-50 text-orange-700 font-bold rounded text-[11px]">
                      Daraz Seller
                    </span>
                    <h3 className="text-sm font-bold text-[#172033]">{conn.sellerName}</h3>
                  </div>
                  <p className="text-xs text-slate-500 font-mono-num mt-1">
                    Seller Code: {conn.sellerCode} · Key: {conn.appKeyHint}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-[#07865F] rounded text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3" /> যুক্ত আছে
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg">
                <div>
                  <p className="text-slate-500">অটো স্টক সিঙ্ক</p>
                  <p className="font-bold">{conn.autoSyncStock ? 'চালু' : 'বন্ধ'}</p>
                </div>
                <div>
                  <p className="text-slate-500">সিঙ্ককৃত অর্ডার</p>
                  <p className="font-bold font-mono-num">
                    {conn.syncedOrdersCount || 0}টি {conn.lastSyncedAt ? `(${conn.lastSyncedAt})` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={syncingId === conn.id}
                  onClick={() => handleSyncOrders(conn)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingId === conn.id ? 'animate-spin' : ''}`} />
                  {syncingId === conn.id ? 'সিঙ্ক হচ্ছে...' : 'অর্ডার সিঙ্ক করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDisconnect(conn)}
                  className="p-2 text-slate-400 hover:text-red-600 border border-[#E5E7EB] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Synced Daraz Orders */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-sm font-bold">Daraz থেকে আগত অর্ডার ({darazOrders.length})</h3>
        </div>
        {darazOrders.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">এখনো কোনো Daraz অর্ডার সিঙ্ক করা হয়নি</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500">
                <tr>
                  <th className="py-3 px-4">অর্ডার নম্বর</th>
                  <th className="py-3 px-4">কাস্টমার</th>
                  <th className="py-3 px-4">ঠিকানা</th>
                  <th className="py-3 px-4">মোট টাকা</th>
                  <th className="py-3 px-4 text-right">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {darazOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{o.orderNumber}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold">{o.customerName}</p>
                      <p className="font-mono-num text-slate-400">{o.customerPhone}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{o.address}</td>
                    <td className="py-3 px-4 font-mono-num font-bold">{formatBDT(o.totalAmount)}</td>
                    <td className="py-3 px-4 text-right">
                      <span className="px-2 py-0.5 bg-slate-100 rounded font-semibold">{o.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Connect Daraz Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-orange-500" /> Daraz সেলার অ্যাকাউন্ট যুক্ত করুন
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleConnect} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Daraz শপের নাম *</label>
                <input
                  required
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder="যেমন: Fashion House BD"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Seller Short Code</label>
                <input
                  value={sellerCode}
                  onChange={(e) => setSellerCode(e.target.value)}
                  placeholder="যেমন: BD10924"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Daraz Open Platform App Key / Token *</label>
                <input
                  required
                  value={appKey}
                  onChange={(e) => setAppKey(e.target.value)}
                  placeholder="আপনার Daraz API App Key লিখুন"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg cursor-pointer">
                <span className="font-semibold">অর্ডার আসার সাথে সাথে স্টক সিঙ্ক করুন</span>
                <input
                  type="checkbox"
                  checked={autoSyncStock}
                  onChange={(e) => setAutoSyncStock(e.target.checked)}
                  className="accent-[#07865F]"
                />
              </label>
              <a
                href="https://open.daraz.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#07865F] hover:underline"
              >
                <ExternalLink className="w-3 h-3" /> Daraz Open Platform ডকুমেন্টেশন
              </a>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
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
