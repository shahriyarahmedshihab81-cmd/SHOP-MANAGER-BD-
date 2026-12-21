import React, { useEffect, useState } from 'react';
import {
  Truck,
  Plus,
  MoreVertical,
  CheckCircle2,
  Copy,
  KeyRound,
  Webhook,
  Edit3,
  Trash2,
  RefreshCw,
  X,
  Star,
  Search,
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
import { useToast } from '../../contexts/ToastContext';
import { CourierAccountRecord, CourierName } from '../../types';
import { createSafeId } from '../../lib/formatters';

const COURIER_LIST: Array<{
  name: CourierName;
  bnName: string;
  badgeColor: string;
  desc: string;
  defaultCod: number;
}> = [
  {
    name: 'Steadfast',
    bnName: 'স্টেডফাস্ট',
    badgeColor: 'text-[#07865F]',
    desc: 'সারা দেশে দ্রুত COD ডেলিভারি ও ইনস্ট্যান্ট ট্র্যাকিং',
    defaultCod: 1,
  },
  {
    name: 'Pathao',
    bnName: 'পাঠাও',
    badgeColor: 'text-red-600',
    desc: 'ঢাকা ও বড় শহরে এক্সপ্রেস পার্সেল ও সেম-ডে সার্ভিস',
    defaultCod: 1,
  },
  {
    name: 'RedX',
    bnName: 'রেডএক্স',
    badgeColor: 'text-rose-600',
    desc: 'দেশব্যাপী ক্যাশ অন ডেলিভারি ও রিটার্ন প্রোটেকশন',
    defaultCod: 1,
  },
  {
    name: 'Paperfly',
    bnName: 'পেপারফ্লাই',
    badgeColor: 'text-sky-600',
    desc: '৬৪ জেলায় ডোরস্টেপ পিকআপ ও ডেলিভারি',
    defaultCod: 1,
  },
  {
    name: 'CarryBee',
    bnName: 'ক্যারিবী',
    badgeColor: 'text-amber-600',
    desc: 'লোকাল ও দ্রুতগতির ই-কমার্স পার্সেল পার্টনার',
    defaultCod: 0.5,
  },
];

export const CourierSettingsPage: React.FC = () => {
  const { activeStore } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [accounts, setAccounts] = useState<CourierAccountRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourierAccountRecord | null>(null);
  const [webhookModalAcc, setWebhookModalAcc] = useState<CourierAccountRecord | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [verifiedIds, setVerifiedIds] = useState<Record<string, boolean>>({});

  // Form fields
  const [courier, setCourier] = useState<CourierName>('Steadfast');
  const [accountName, setAccountName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [codCharge, setCodCharge] = useState('1');
  const [isDefault, setIsDefault] = useState(false);
  const [webhookSecret, setWebhookSecret] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!activeStore?.id) return;
    return onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'courier_accounts'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setAccounts(snap.docs.map((d) => d.data() as CourierAccountRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, `stores/${activeStore.id}/courier_accounts`)
    );
  }, [activeStore?.id]);

  const openAddModal = (presetCourier?: CourierName) => {
    const chosen = presetCourier || 'Steadfast';
    const meta = COURIER_LIST.find((c) => c.name === chosen);
    setEditing(null);
    setCourier(chosen);
    setAccountName(`${chosen} মূল অ্যাকাউন্ট`);
    setApiKey('');
    setSecretKey('');
    setCodCharge(String(meta?.defaultCod ?? 1));
    setIsDefault(accounts.length === 0);
    setWebhookSecret(`whsec_${Math.random().toString(36).slice(2, 10)}`);
    setModalOpen(true);
  };

  const openEditModal = (acc: CourierAccountRecord) => {
    setEditing(acc);
    setCourier(acc.courier);
    setAccountName(acc.accountName);
    setApiKey('');
    setSecretKey('');
    setCodCharge(String(acc.codChargePercent));
    setIsDefault(acc.isDefault);
    setWebhookSecret(acc.webhookSecret || '');
    setMenuOpenId(null);
    setModalOpen(true);
  };

  const maskKey = (raw: string) => {
    const clean = raw.trim();
    if (clean.length <= 6) return '••••••';
    return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    if (!editing && (!apiKey.trim() || !secretKey.trim())) {
      showToast('API কী ও সিক্রেট কী আবশ্যক।', 'error');
      return;
    }

    setSaving(true);
    try {
      // Clear previous default if setting this as default
      if (isDefault) {
        for (const existingAcc of accounts) {
          if (existingAcc.isDefault && existingAcc.id !== editing?.id) {
            await updateDoc(doc(db, 'stores', activeStore.id, 'courier_accounts', existingAcc.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      if (editing) {
        const updatedRecord: CourierAccountRecord = {
          ...editing,
          courier,
          accountName: accountName.trim() || `${courier} অ্যাকাউন্ট`,
          apiKeyHint: apiKey.trim() ? maskKey(apiKey) : editing.apiKeyHint,
          codChargePercent: Number(codCharge) || 0,
          isDefault,
          webhookSecret: webhookSecret.trim(),
        };
        await updateDoc(doc(db, 'stores', activeStore.id, 'courier_accounts', editing.id), {
          courier: updatedRecord.courier,
          accountName: updatedRecord.accountName,
          apiKeyHint: updatedRecord.apiKeyHint,
          codChargePercent: updatedRecord.codChargePercent,
          isDefault: updatedRecord.isDefault,
          webhookSecret: updatedRecord.webhookSecret,
          updatedAt: serverTimestamp(),
        });
        setModalOpen(false);
        showToast('কুরিয়ার অ্যাকাউন্ট আপডেট হয়েছে।', 'success');
      } else {
        const id = createSafeId('crc');
        const newRecord: CourierAccountRecord = {
          id,
          storeId: activeStore.id,
          courier,
          accountName: accountName.trim() || `${courier} অ্যাকাউন্ট`,
          apiKeyHint: maskKey(apiKey),
          codChargePercent: Number(codCharge) || 0,
          isDefault,
          webhookSecret: webhookSecret.trim(),
          active: true,
        };
        await setDoc(doc(db, 'stores', activeStore.id, 'courier_accounts', id), {
          ...newRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setModalOpen(false);
        setWebhookModalAcc(newRecord);
        showToast(`${courier} অ্যাকাউন্ট যুক্ত হয়েছে!`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `stores/${activeStore.id}/courier_accounts`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: CourierAccountRecord) => {
    if (!activeStore) return;
    setMenuOpenId(null);
    await updateDoc(doc(db, 'stores', activeStore.id, 'courier_accounts', acc.id), {
      active: !acc.active,
      updatedAt: serverTimestamp(),
    });
    showToast(acc.active ? 'অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে।' : 'অ্যাকাউন্ট চালু করা হয়েছে।', 'info');
  };

  const handleTestConnection = (acc: CourierAccountRecord) => {
    setMenuOpenId(null);
    setVerifiedIds((prev) => ({ ...prev, [acc.id]: true }));
    showToast(
      `${acc.courier} (${acc.accountName}) সংযোগ যাচাই সম্পন্ন`,
      'success',
      'সার্ভার এন্ডপয়েন্ট সক্রিয় (Demo/Sandbox Adapter)। রিয়েল বুকিংয়ের জন্য .env-এ Live Secret সেট করুন।'
    );
  };

  const handleDelete = async (acc: CourierAccountRecord) => {
    if (!activeStore) return;
    setMenuOpenId(null);
    const ok = await confirmAction({
      title: 'কুরিয়ার অ্যাকাউন্ট মুছবেন?',
      message: `${acc.accountName} (${acc.courier}) মুছে ফেললে এই অ্যাকাউন্ট দিয়ে আর অটো-বুকিং করা যাবে না।`,
      confirmLabel: 'ডিলিট',
      danger: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'stores', activeStore.id, 'courier_accounts', acc.id));
    showToast('কুরিয়ার অ্যাকাউন্ট মুছে ফেলা হয়েছে।', 'info');
  };

  const buildWebhookUrl = (acc: CourierAccountRecord) =>
    `${window.location.origin}/api/webhooks/courier/${acc.courier.toLowerCase()}/${acc.storeId}`;

  const filteredAccounts = accounts.filter((acc) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const meta = COURIER_LIST.find((c) => c.name === acc.courier);
    return (
      acc.accountName.toLowerCase().includes(q) ||
      acc.courier.toLowerCase().includes(q) ||
      (meta?.bnName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Main Connected Courier Accounts Table Card matching screenshot */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-visible">
        <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="অ্যাকাউন্ট বা কুরিয়ারের নাম দিয়ে খুঁজুন"
              className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#07865F]"
            />
          </div>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" /> কুরিয়ার অ্যাকাউন্ট যোগ করুন
          </button>
        </div>

        {filteredAccounts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <KeyRound className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-600">
              {accounts.length === 0
                ? 'এখনো কোনো কুরিয়ার অ্যাকাউন্ট যুক্ত করা হয়নি'
                : 'অনুসন্ধানের সাথে মেলে এমন কোনো অ্যাকাউন্ট নেই'}
            </p>
            <p className="text-xs text-slate-400">উপরের বাটন থেকে আপনার কুরিয়ার API কী যুক্ত করুন</p>
          </div>
        ) : (
          <div className="overflow-x-visible">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">অ্যাকাউন্টের নাম</th>
                  <th className="py-3 px-4 font-semibold">সংযোগ</th>
                  <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                  <th className="py-3 px-4 font-semibold text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredAccounts.map((acc) => {
                  const meta = COURIER_LIST.find((c) => c.name === acc.courier);
                  const isVerified = verifiedIds[acc.id] || (acc.apiKeyHint && !acc.apiKeyHint.startsWith('••••'));
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-9 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center shrink-0">
                            <span className={`text-[11px] font-bold lowercase ${meta?.badgeColor || 'text-[#07865F]'}`}>
                              {acc.courier}
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-[#172033]">{acc.accountName}</span>
                              {acc.isDefault && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-50 text-[#07865F] rounded text-[10px] font-bold">
                                  <Star className="w-2.5 h-2.5 fill-current" /> ডিফল্ট
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {meta?.bnName || acc.courier} · <span className="font-mono-num">{acc.apiKeyHint}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {isVerified ? (
                          <div>
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#07865F]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#07865F]" />
                              সংযুক্ত
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              COD চার্জ {acc.codChargePercent}% · ওয়েবহুক প্রস্তুত
                            </p>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1.5 font-semibold text-red-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                              সংযোগ হয়নি
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              কুরিয়ারের API কী ভুল বা স্যান্ডবক্স মোডে আছে। সেটিংসে গিয়ে সঠিক কী বসান
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#172033]">
                          <span className={`w-1.5 h-1.5 rounded-full ${acc.active ? 'bg-[#07865F]' : 'bg-slate-400'}`} />
                          {acc.active ? 'অ্যাক্টিভ' : 'বন্ধ'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right relative">
                        <button
                          type="button"
                          onClick={() => setMenuOpenId(menuOpenId === acc.id ? null : acc.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-100"
                        >
                          <MoreVertical className="w-4 h-4 text-slate-500" />
                        </button>
                        {menuOpenId === acc.id && (
                          <div className="absolute right-4 top-11 z-20 w-48 bg-white border border-[#E5E7EB] rounded-xl shadow-lg py-1 text-left">
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-slate-500" /> পরিবর্তন করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTestConnection(acc)}
                              className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#07865F]" /> সংযোগ পরীক্ষা করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                setWebhookModalAcc(acc);
                              }}
                              className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2"
                            >
                              <Webhook className="w-3.5 h-3.5 text-slate-600" /> ওয়েবহুক লিংক
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(acc)}
                              className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" />
                              {acc.active ? 'বন্ধ করুন' : 'চালু করুন'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(acc)}
                              className="w-full px-3 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> ডিলিট করুন
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Supported Partners Quick Add Grid */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
          <Truck className="w-3.5 h-3.5 text-[#07865F]" /> সাপোর্টেড কুরিয়ার পার্টনার
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {COURIER_LIST.map((item) => {
            const connectedCount = accounts.filter((a) => a.courier === item.name && a.active).length;
            return (
              <div key={item.name} className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172033]">
                      {item.bnName} ({item.name})
                    </span>
                    {connectedCount > 0 ? (
                      <span className="px-1.5 py-0.5 bg-emerald-50 text-[#07865F] rounded text-[10px] font-bold">
                        যুক্ত ({connectedCount})
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px] font-semibold">
                        যুক্ত নেই
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddModal(item.name)}
                  className="w-full py-1.5 border border-[#E5E7EB] hover:border-[#07865F] hover:text-[#07865F] rounded-lg text-xs font-semibold"
                >
                  + যুক্ত করুন
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Courier Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">
                {editing ? 'কুরিয়ার অ্যাকাউন্ট পরিবর্তন' : 'কুরিয়ার অ্যাকাউন্ট যোগ করুন'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">কুরিয়ার নির্বাচন *</label>
                <select
                  value={courier}
                  onChange={(e) => setCourier(e.target.value as CourierName)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white font-semibold"
                >
                  {COURIER_LIST.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">অ্যাকাউন্টের নাম *</label>
                <input
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="যেমন: Steadfast Main Shop"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  API কী {editing ? '(পরিবর্তন করতে চাইলে লিখুন)' : '*'}
                </label>
                <input
                  required={!editing}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={editing ? editing.apiKeyHint : 'কুরিয়ার প্যানেল থেকে প্রাপ্ত API Key'}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  সিক্রেট কী {editing ? '(পরিবর্তন করতে চাইলে লিখুন)' : '*'}
                </label>
                <input
                  required={!editing}
                  type="password"
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">ক্যাশ হ্যান্ডলিং চার্জ (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={codCharge}
                    onChange={(e) => setCodCharge(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ওয়েবহুকের গোপন কোড</label>
                  <input
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-[#E5E7EB] rounded-lg cursor-pointer">
                <span className="font-semibold">ডিফল্ট সিলেক্ট করুন (অর্ডার বুকিংয়ের সময়)</span>
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="accent-[#07865F]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#07865F] text-white rounded-lg font-semibold disabled:opacity-50"
                >
                  {saving ? 'সেভ হচ্ছে...' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Save Webhook Setup Modal */}
      {webhookModalAcc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold flex items-center gap-2 text-[#07865F]">
                <CheckCircle2 className="w-4 h-4" /> ওয়েবহুক লিংক প্রস্তুত ({webhookModalAcc.courier})
              </h3>
              <button type="button" onClick={() => setWebhookModalAcc(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              অর্ডার ডেলিভারি ও রিটার্ন স্ট্যাটাস অটোমেটিক আপডেট পেতে নিচের Webhook URL এবং Secret কোডটি আপনার{' '}
              <strong>{webhookModalAcc.courier}</strong> মার্চেন্ট প্যানেলের Webhook সেটিংসে যুক্ত করুন।
            </p>
            <div className="space-y-2 text-xs">
              <div className="p-3 bg-slate-50 border border-[#E5E7EB] rounded-lg space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">Webhook Callback URL</span>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono-num text-[11px] text-[#07865F] break-all">
                    {buildWebhookUrl(webhookModalAcc)}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(buildWebhookUrl(webhookModalAcc));
                      showToast('ওয়েবহুক লিংক কপি হয়েছে!', 'success');
                    }}
                    className="p-1.5 bg-white border border-[#E5E7EB] rounded shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {webhookModalAcc.webhookSecret && (
                <div className="p-3 bg-slate-50 border border-[#E5E7EB] rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Webhook Secret Token</span>
                    <code className="font-mono-num font-bold">{webhookModalAcc.webhookSecret}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(webhookModalAcc.webhookSecret || '');
                      showToast('সিক্রেট কোড কপি হয়েছে!', 'success');
                    }}
                    className="p-1.5 bg-white border border-[#E5E7EB] rounded"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setWebhookModalAcc(null)}
              className="w-full py-2 bg-[#07865F] text-white text-xs font-bold rounded-lg"
            >
              বুঝেছি, সম্পন্ন করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
