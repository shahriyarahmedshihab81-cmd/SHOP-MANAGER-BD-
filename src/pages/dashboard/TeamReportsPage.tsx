import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  UserCheck,
  Plus,
  Trash2,
  BarChart3,
  Download,
  Printer,
  X,
  Lock,
  Search,
  Filter,
  Edit3,
  ArrowLeft,
  Phone,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { MemberRole, StoreMember } from '../../types';
import { exportToCSV, formatBDT, normalizeBDPhone } from '../../lib/formatters';
import {
  ROLE_LABELS,
  SELECTABLE_STAFF_ROLES,
  getDefaultPermissionsForRole,
  getMemberCapabilities,
} from '../../lib/permissions';
import {
  provisionStaffAuthAccount,
  sendStaffPasswordReset,
  sha256Hex,
} from '../../lib/staffAuth';

const ATTENDANCE_LABELS: Record<NonNullable<StoreMember['attendanceToday']>, string> = {
  present: 'উপস্থিত',
  late: 'বিলম্ব',
  absent: 'অনুপস্থিত',
  leave: 'ছুটি',
};

export const TeamPage: React.FC = () => {
  const { activeStore, currentMember, user } = useAuth();
  const { members } = useStoreData();
  const { showToast, confirmAction } = useToast();

  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const canManageTeam = caps.canManageTeam;
  const canViewFinancials = caps.canViewFinancials;

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StoreMember['status']>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [addViewOpen, setAddViewOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StoreMember | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<MemberRole | ''>('');
  const [status, setStatus] = useState<StoreMember['status']>('active');
  const [attendanceToday, setAttendanceToday] = useState<NonNullable<StoreMember['attendanceToday']>>('present');
  const [salary, setSalary] = useState('12000');
  const [canFin, setCanFin] = useState(false);
  const [canOrd, setCanOrd] = useState(true);
  const [canInv, setCanInv] = useState(false);
  const [canCour, setCanCour] = useState(true);
  const [canTeam, setCanTeam] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [resettingPass, setResettingPass] = useState(false);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q)
      );
    });
  }, [members, searchTerm, roleFilter, statusFilter]);

  const totalSalary = useMemo(() => members.reduce((s, m) => s + (m.salary || 0), 0), [members]);

  const applyRoleSelection = (nextRole: MemberRole | '') => {
    setRole(nextRole);
    if (!nextRole) return;
    const defs = getDefaultPermissionsForRole(nextRole);
    setCanFin(defs.canFin);
    setCanOrd(defs.canOrd);
    setCanInv(defs.canInv);
    setCanCour(defs.canCour);
    setCanTeam(defs.canTeam);
  };

  const openAddView = () => {
    setEditingMember(null);
    setName('');
    setPhone('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setRole('');
    setStatus('active');
    setAttendanceToday('present');
    setSalary('12000');
    setCanFin(false);
    setCanOrd(true);
    setCanInv(false);
    setCanCour(false);
    setCanTeam(false);
    setAddViewOpen(true);
  };

  const openEditModal = (m: StoreMember) => {
    setEditingMember(m);
    setName(m.name);
    setPhone(m.phone || '');
    setEmail(m.email || '');
    setPassword('');
    setShowPassword(false);
    setResettingPass(false);
    setRole(m.role);
    setStatus(m.status || 'active');
    setAttendanceToday(m.attendanceToday || 'present');
    setSalary(String(m.salary ?? 0));
    setCanFin(m.canViewFinancials);
    setCanOrd(m.canManageOrders);
    setCanInv(m.canManageInventory);
    setCanCour(m.canManageCourier);
    setCanTeam(m.canManageTeam);
    setModalOpen(true);
  };

  const handleSendResetEmail = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showToast('রিসেট লিংক পাঠাতে আগে সঠিক ইমেইল দিন।', 'error');
      return;
    }
    setResettingPass(true);
    try {
      await sendStaffPasswordReset(cleanEmail);
      showToast('পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে!', 'success', `${cleanEmail}-এ ইনবক্স চেক করতে বলুন।`);
    } catch {
      showToast('রিসেট ইমেইল পাঠানো যায়নি। আগে একটি পাসওয়ার্ড দিয়ে সেভ করুন।', 'error');
    } finally {
      setResettingPass(false);
    }
  };

  const syncStaffAccessRecords = async (params: {
    storeId: string;
    memberId: string;
    staffUid: string;
    cleanEmail: string;
    targetRole: MemberRole;
    staffStatus: StoreMember['status'];
    perms: {
      canFin: boolean;
      canOrd: boolean;
      canInv: boolean;
      canCour: boolean;
      canTeam: boolean;
    };
    oldEmail?: string;
  }) => {
    const { storeId, memberId, staffUid, cleanEmail, targetRole, staffStatus, perms, oldEmail } = params;
    if (targetRole === 'owner' || !cleanEmail || !cleanEmail.includes('@')) return;

    const newHash = await sha256Hex(cleanEmail);
    await setDoc(doc(db, 'staff_directory', newHash), {
      id: newHash,
      storeId,
      memberId,
      uid: staffUid,
      email: cleanEmail,
      role: targetRole,
      status: staffStatus,
      canViewFinancials: perms.canFin,
      canManageOrders: perms.canOrd,
      canManageInventory: perms.canInv,
      canManageCourier: perms.canCour,
      canManageTeam: perms.canTeam,
      updatedAt: serverTimestamp(),
    });

    if (oldEmail && oldEmail.trim().toLowerCase() !== cleanEmail) {
      try {
        const oldHash = await sha256Hex(oldEmail);
        await deleteDoc(doc(db, 'staff_directory', oldHash));
      } catch {
        // non-blocking cleanup
      }
    }

    if (staffUid && !staffUid.startsWith('mem_')) {
      await setDoc(doc(db, 'verified_staff', staffUid), {
        uid: staffUid,
        storeId,
        email: cleanEmail,
        status: staffStatus,
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !name.trim()) {
      showToast('স্টাফের নাম দিন।', 'error');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim() ? normalizeBDPhone(phone) : '';
    const trimmedPass = password.trim();

    if (editingMember) {
      const targetRole: MemberRole = editingMember.role === 'owner' ? 'owner' : role || editingMember.role;
      if (editingMember.role !== 'owner' && trimmedPass.length > 0) {
        if (!cleanEmail || !cleanEmail.includes('@')) {
          showToast('লগইন পাসওয়ার্ড সেট করতে সঠিক ইমেইল দিন।', 'error');
          return;
        }
        if (trimmedPass.length < 6) {
          showToast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 'error');
          return;
        }
      }

      setSavingStaff(true);
      try {
        let resolvedUid = editingMember.uid || editingMember.id;

        if (editingMember.role !== 'owner' && trimmedPass.length >= 6 && cleanEmail) {
          const prov = await provisionStaffAuthAccount(cleanEmail, trimmedPass, name.trim());
          if (!prov.ok) {
            showToast(prov.message, 'error');
            setSavingStaff(false);
            return;
          }
          resolvedUid = prov.uid;
        }

        if (resolvedUid !== editingMember.id && editingMember.role !== 'owner') {
          await setDoc(doc(db, 'stores', activeStore.id, 'members', resolvedUid), {
            id: resolvedUid,
            uid: resolvedUid,
            storeId: activeStore.id,
            name: name.trim(),
            email: cleanEmail,
            phone: cleanPhone,
            role: targetRole,
            salary: Math.max(0, Number(salary) || 0),
            status,
            attendanceToday,
            canViewFinancials: canFin,
            canManageOrders: canOrd,
            canManageInventory: canInv,
            canManageCourier: canCour,
            canManageTeam: canTeam,
            lastLoginAt: editingMember.lastLoginAt || '',
            createdAt: editingMember.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await deleteDoc(doc(db, 'stores', activeStore.id, 'members', editingMember.id)).catch(() => {});
        } else {
          await updateDoc(doc(db, 'stores', activeStore.id, 'members', editingMember.id), {
            name: name.trim(),
            email: cleanEmail,
            phone: cleanPhone,
            role: targetRole,
            salary: Math.max(0, Number(salary) || 0),
            status,
            attendanceToday,
            canViewFinancials: canFin,
            canManageOrders: canOrd,
            canManageInventory: canInv,
            canManageCourier: canCour,
            canManageTeam: canTeam,
            updatedAt: serverTimestamp(),
          });
        }

        await syncStaffAccessRecords({
          storeId: activeStore.id,
          memberId: resolvedUid,
          staffUid: resolvedUid,
          cleanEmail,
          targetRole,
          staffStatus: status,
          perms: { canFin, canOrd, canInv, canCour, canTeam },
          oldEmail: editingMember.email,
        });

        setModalOpen(false);
        showToast(
          trimmedPass.length >= 6
            ? 'স্টাফের তথ্য ও লগইন অ্যাক্সেস আপডেট হয়েছে।'
            : 'স্টাফের তথ্য আপডেট হয়েছে।',
          'success'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stores/${activeStore.id}/members/${editingMember.id}`);
      } finally {
        setSavingStaff(false);
      }
      return;
    }

    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      showToast('স্টাফের সঠিক মোবাইল নম্বর দিন।', 'error');
      return;
    }
    if (!role) {
      showToast('স্টাফের রোল সিলেক্ট করুন।', 'error');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showToast('স্টাফ লগইনের জন্য সঠিক ইমেইল দিন।', 'error');
      return;
    }
    if (trimmedPass.length < 6) {
      showToast('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।', 'error');
      return;
    }

    setSavingStaff(true);
    try {
      const prov = await provisionStaffAuthAccount(cleanEmail, trimmedPass, name.trim());
      if (!prov.ok) {
        showToast(prov.message, 'error');
        setSavingStaff(false);
        return;
      }

      const staffUid = prov.uid;
      await setDoc(doc(db, 'stores', activeStore.id, 'members', staffUid), {
        id: staffUid,
        uid: staffUid,
        storeId: activeStore.id,
        name: name.trim(),
        email: cleanEmail,
        phone: normalizeBDPhone(phone),
        role,
        salary: Math.max(0, Number(salary) || 0),
        status,
        attendanceToday,
        canViewFinancials: canFin,
        canManageOrders: canOrd,
        canManageInventory: canInv,
        canManageCourier: canCour,
        canManageTeam: canTeam,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await syncStaffAccessRecords({
        storeId: activeStore.id,
        memberId: staffUid,
        staffUid,
        cleanEmail,
        targetRole: role,
        staffStatus: status,
        perms: { canFin, canOrd, canInv, canCour, canTeam },
      });

      setAddViewOpen(false);
      showToast('নতুন স্টাফ যুক্ত হয়েছে! ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${activeStore.id}/members`);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteMember = async (m: StoreMember) => {
    if (!activeStore || m.role === 'owner') return;
    const ok = await confirmAction({
      title: 'স্টাফ সরিয়ে দেবেন?',
      message: `${m.name}-কে টিম থেকে অপসারণ করবেন?`,
      confirmLabel: 'অপসারণ করুন',
      danger: true,
    });
    if (!ok) return;
    await deleteDoc(doc(db, 'stores', activeStore.id, 'members', m.id));
    if (m.email) {
      const hash = await sha256Hex(m.email);
      await deleteDoc(doc(db, 'staff_directory', hash)).catch(() => {});
    }
    if (m.uid && !m.uid.startsWith('mem_')) {
      await deleteDoc(doc(db, 'verified_staff', m.uid)).catch(() => {});
    }
    setModalOpen(false);
    showToast('স্টাফ অপসারণ করা হয়েছে।', 'info');
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredMembers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredMembers.map((m) => m.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  if (addViewOpen) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setAddViewOpen(false)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#07865F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> স্টাফ তালিকায় ফিরে যান
          </button>
          <span className="text-xs font-bold text-[#172033]">স্টাফ যোগ করুন</span>
        </div>

        <form onSubmit={handleSaveMember} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="divide-y divide-[#E5E7EB] text-xs">
            {/* Section 1: স্টাফের পরিচয় */}
            <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-3">
                <h3 className="font-bold text-[#172033]">স্টাফের পরিচয়</h3>
                <p className="text-[11px] text-slate-500 mt-1">নাম, মোবাইল নম্বর আর কী কাজ করবে</p>
              </div>
              <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">স্টাফের নাম *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="স্টাফের পুরো নাম"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">মোবাইল নম্বর *</label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXX-XXXXXX"
                      className="w-full pl-8 pr-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">রোল *</label>
                  <select
                    required
                    value={role}
                    onChange={(e) => applyRoleSelection(e.target.value as MemberRole | '')}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white focus:outline-none focus:border-[#07865F]"
                  >
                    <option value="">সিলেক্ট করুন</option>
                    {SELECTABLE_STAFF_ROLES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">মাসিক বেতন (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    placeholder="12000"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num focus:outline-none focus:border-[#07865F]"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: লগইন */}
            <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-3">
                <h3 className="font-bold text-[#172033]">লগইন</h3>
                <p className="text-[11px] text-slate-500 mt-1">এই ইমেইল আর পাসওয়ার্ড দিয়ে স্টাফ আলাদাভাবে লগইন করবে</p>
              </div>
              <div className="lg:col-span-9 grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">ইমেইল *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#172033] mb-1.5">পাসওয়ার্ড *</label>
                  <div className="relative">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-3 pr-9 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">কমপক্ষে ৬ অক্ষর</p>
                </div>
              </div>
            </div>

            {/* Section 3: অ্যাক্সেস অনুমতি (Permissions) */}
            <div className="p-6 grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-3">
                <h3 className="font-bold text-[#172033]">অ্যাক্সেস অনুমতি</h3>
                <p className="text-[11px] text-slate-500 mt-1">রোল অনুযায়ী স্বয়ংক্রিয়ভাবে সেট হয়, চাইলে পরিবর্তন করতে পারেন</p>
              </div>
              <div className="lg:col-span-9 flex flex-wrap gap-3">
                {[
                  { checked: canOrd, onChange: setCanOrd, label: 'অর্ডার ও কনফার্মেশন ডেস্ক' },
                  { checked: canCour, onChange: setCanCour, label: 'কুরিয়ার বুকিং ও ডেলিভারি' },
                  { checked: canInv, onChange: setCanInv, label: 'প্রোডাক্ট ও ইনভেন্টরি' },
                  { checked: canFin, onChange: setCanFin, label: 'আর্থিক হিসাব ও লাভ-ক্ষতি' },
                  { checked: canTeam, onChange: setCanTeam, label: 'টিম ও হাজিরা পরিচালনা' },
                ].map((perm) => (
                  <label
                    key={perm.label}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                      perm.checked ? 'border-[#07865F] bg-emerald-50/50 text-[#172033] font-semibold' : 'border-[#E5E7EB] text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={perm.checked}
                      onChange={(e) => perm.onChange(e.target.checked)}
                      className="accent-[#07865F]"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-slate-50/60 border-t border-[#E5E7EB] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddViewOpen(false)}
              className="px-4 py-2 bg-white border border-[#E5E7EB] hover:bg-slate-50 rounded-lg text-xs font-semibold text-[#172033]"
            >
              ক্যানসেল
            </button>
            <button
              type="submit"
              disabled={savingStaff}
              className="px-5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
            >
              {savingStaff ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Main Staff Table Card matching reference screenshot */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-visible">
        <div className="p-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="নাম, মোবাইল বা ইমেইল দিয়ে খুঁজুন"
              className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#07865F]"
            />
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setFilterOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg text-xs font-semibold ${
                roleFilter !== 'all' || statusFilter !== 'all'
                  ? 'border-[#07865F] text-[#07865F] bg-emerald-50/50'
                  : 'border-[#E5E7EB] text-[#172033] bg-white hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" /> ফিল্টার
            </button>

            {filterOpen && (
              <div className="absolute right-0 top-11 z-20 w-60 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-3 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">রোল</label>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as 'all' | MemberRole)}
                    className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="all">সব রোল</option>
                    {SELECTABLE_STAFF_ROLES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                    <option value="owner">মালিক</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">স্ট্যাটাস</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | StoreMember['status'])}
                    className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="all">সব স্ট্যাটাস</option>
                    <option value="active">অ্যাক্টিভ</option>
                    <option value="on_leave">ছুটিতে</option>
                    <option value="inactive">নিষ্ক্রিয়</option>
                  </select>
                </div>
                <div className="flex justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRoleFilter('all');
                      setStatusFilter('all');
                    }}
                    className="text-slate-500 hover:underline"
                  >
                    রিসেট
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="px-2.5 py-1 bg-[#07865F] text-white rounded font-semibold"
                  >
                    ঠিক আছে
                  </button>
                </div>
              </div>
            )}

            {canManageTeam && (
              <button
                type="button"
                onClick={openAddView}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" /> স্টাফ যোগ করুন
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50/70 border-b border-[#E5E7EB] text-slate-500">
              <tr>
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={filteredMembers.length > 0 && selectedIds.length === filteredMembers.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 accent-[#07865F]"
                  />
                </th>
                <th className="py-3 px-3 font-semibold">নাম</th>
                <th className="py-3 px-3 font-semibold">রোল</th>
                <th className="py-3 px-3 font-semibold">স্ট্যাটাস</th>
                <th className="py-3 px-3 font-semibold">শেষ লগইন</th>
                <th className="py-3 px-4 font-semibold text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    কোনো স্টাফ পাওয়া যায়নি
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => {
                  const initial = (m.name || 'S').trim().charAt(0).toUpperCase();
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(m.id)}
                          onChange={() => toggleSelectOne(m.id)}
                          className="rounded border-slate-300 accent-[#07865F]"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 font-bold flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div>
                            <p className="font-bold text-[#172033]">{m.name}</p>
                            <p className="text-[11px] font-mono-num text-slate-500">
                              {m.phone || m.email || '-'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-[#172033]">
                        {ROLE_LABELS[m.role] || m.role}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#172033]">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              m.status === 'active'
                                ? 'bg-[#07865F]'
                                : m.status === 'on_leave'
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400'
                            }`}
                          />
                          {m.status === 'active' ? 'অ্যাক্টিভ' : m.status === 'on_leave' ? 'ছুটিতে' : 'নিষ্ক্রিয়'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-slate-500 font-mono-num">
                        {m.lastLoginAt || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {canManageTeam && (
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] hover:border-[#07865F] hover:text-[#07865F] bg-white rounded-lg font-semibold text-[#172033]"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> এডিট করুন
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Compact Team Summary Bar */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">মোট স্টাফ</span>
          <span className="text-sm font-bold font-mono-num text-[#172033]">{members.length} জন</span>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">আজ উপস্থিত</span>
          <span className="text-sm font-bold font-mono-num text-[#07865F]">
            {members.filter((m) => m.attendanceToday === 'present').length} জন
          </span>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">মাসিক বেতন বিল</span>
          <span className="text-sm font-bold font-mono-num text-[#172033]">
            {canViewFinancials ? formatBDT(totalSalary) : 'গোপন'}
          </span>
        </div>
      </div>

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#07865F]" />{' '}
                {editingMember ? 'স্টাফ তথ্য পরিবর্তন করুন' : 'নতুন স্টাফ যোগ করুন'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">নাম *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">মোবাইল</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>
              {editingMember?.role !== 'owner' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold">লগইন পাসওয়ার্ড</label>
                    {email.trim() && (
                      <button
                        type="button"
                        disabled={resettingPass}
                        onClick={handleSendResetEmail}
                        className="text-[11px] font-semibold text-[#07865F] hover:underline disabled:opacity-50"
                      >
                        {resettingPass ? 'পাঠানো হচ্ছে...' : 'রিসেট ইমেইল পাঠান'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="পাসওয়ার্ড সেট বা লিংক করতে লিখুন (কমপক্ষে ৬ অক্ষর)"
                      className="w-full pl-3 pr-9 py-2 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    আগের পাসওয়ার্ড অপরিবর্তিত রাখতে চাইলে খালি রাখুন
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">রোল</label>
                  <select
                    disabled={editingMember?.role === 'owner'}
                    value={role}
                    onChange={(e) => applyRoleSelection(e.target.value as MemberRole)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {editingMember?.role === 'owner' && <option value="owner">মালিক</option>}
                    {SELECTABLE_STAFF_ROLES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                    {editingMember &&
                      editingMember.role !== 'owner' &&
                      !SELECTABLE_STAFF_ROLES.some((r) => r.value === editingMember.role) && (
                        <option value={editingMember.role}>
                          {ROLE_LABELS[editingMember.role] || editingMember.role}
                        </option>
                      )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">মাসিক বেতন (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">স্ট্যাটাস</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StoreMember['status'])}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="active">অ্যাক্টিভ</option>
                    <option value="on_leave">ছুটিতে</option>
                    <option value="inactive">নিষ্ক্রিয়</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">আজকের হাজিরা</label>
                  <select
                    value={attendanceToday}
                    onChange={(e) =>
                      setAttendanceToday(e.target.value as NonNullable<StoreMember['attendanceToday']>)
                    }
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {Object.entries(ATTENDANCE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="font-semibold">অ্যাক্সেস অনুমতি (Permissions)</p>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={canOrd} onChange={(e) => setCanOrd(e.target.checked)} className="accent-[#07865F]" />
                  অর্ডার ও কনফার্মেশন ডেস্ক পরিচালনা
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={canCour} onChange={(e) => setCanCour(e.target.checked)} className="accent-[#07865F]" />
                  কুরিয়ার বুকিং ও ডেলিভারি
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={canInv} onChange={(e) => setCanInv(e.target.checked)} className="accent-[#07865F]" />
                  প্রোডাক্ট ও ইনভেন্টরি ম্যানেজমেন্ট
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={canFin} onChange={(e) => setCanFin(e.target.checked)} className="accent-[#07865F]" />
                  আর্থিক হিসাব, ক্রয়মূল্য ও লাভ-ক্ষতি দেখা
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={canTeam} onChange={(e) => setCanTeam(e.target.checked)} className="accent-[#07865F]" />
                  টিম ও হাজিরা পরিচালনা
                </label>
              </div>
              <div className="flex items-center justify-between pt-2">
                {editingMember && editingMember.role !== 'owner' ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteMember(editingMember)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> অপসারণ
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={savingStaff}
                    className="px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white font-semibold rounded-lg disabled:opacity-60"
                  >
                    {savingStaff ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const PIE_COLORS = ['#07865F', '#13B981', '#F59E0B', '#EF4444', '#6366F1'];

export const ReportsPage: React.FC = () => {
  const { activeStore, currentMember, user } = useAuth();
  const { orders, parcels, products, customers, transactions } = useStoreData();
  const [searchParams] = useSearchParams();
  const caps = getMemberCapabilities(currentMember, activeStore, user?.uid);
  const canViewFinancials = caps.canViewFinancials;

  const allowedReportTabs = useMemo(() => {
    const allTabs: Array<{ key: 'sales' | 'delivery' | 'inventory' | 'courier' | 'statement' | 'returns' | 'stock' | 'customers'; label: string; allowed: boolean }> = [
      { key: 'sales', label: 'অর্ডার রিপোর্ট', allowed: caps.canManageOrders || caps.canViewFinancials },
      { key: 'delivery', label: 'ডেলিভারি রিপোর্ট', allowed: caps.canManageCourier || caps.canManageOrders },
      { key: 'inventory', label: 'প্রোডাক্ট রিপোর্ট', allowed: caps.canManageInventory },
      { key: 'courier', label: 'কুরিয়ারের টাকার রিপোর্ট', allowed: caps.canManageCourier && caps.canViewFinancials },
      { key: 'statement', label: 'কুরিয়ার স্টেটমেন্ট', allowed: caps.canManageCourier && caps.canViewFinancials },
      { key: 'returns', label: 'ফেরতের রিপোর্ট', allowed: caps.canManageCourier || caps.canManageOrders },
      { key: 'stock', label: 'স্টক রিপোর্ট', allowed: caps.canManageInventory },
      { key: 'customers', label: 'কাস্টমার রিপোর্ট', allowed: caps.canManageOrders },
    ];
    return allTabs.filter((t) => t.allowed);
  }, [caps.canManageOrders, caps.canManageCourier, caps.canManageInventory, caps.canViewFinancials]);

  const [reportTab, setReportTab] = useState<'sales' | 'delivery' | 'inventory' | 'courier' | 'statement' | 'returns' | 'stock' | 'customers'>('sales');

  useEffect(() => {
    const t = searchParams.get('tab');
    const matched = allowedReportTabs.find((tab) => tab.key === t);
    if (matched) {
      setReportTab(matched.key);
    } else if (allowedReportTabs.length > 0 && !allowedReportTabs.some((tab) => tab.key === reportTab)) {
      setReportTab(allowedReportTabs[0].key);
    }
  }, [searchParams, allowedReportTabs, reportTab]);

  const courierData = useMemo(() => {
    const map: Record<string, { name: string; মোট: number; ডেলিভারি: number; ফেরত: number }> = {};
    parcels.forEach((p) => {
      if (!map[p.courier]) map[p.courier] = { name: p.courier, মোট: 0, ডেলিভারি: 0, ফেরত: 0 };
      map[p.courier].মোট += 1;
      if (p.status === 'Delivered') map[p.courier].ডেলিভারি += 1;
      if (p.status === 'Returned') map[p.courier].ফেরত += 1;
    });
    return Object.values(map);
  }, [parcels]);

  const statusData = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      counts[o.status] = (counts[o.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [orders]);

  const totalRevenue = orders
    .filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned')
    .reduce((s, o) => s + o.totalAmount, 0);
  const totalExpenses = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">রিপোর্ট ও বিজনেস অ্যানালিটিক্স</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            বিক্রি, কুরিয়ার পারফরম্যান্স, স্টক ভ্যালুয়েশন ও কাস্টমার রিপোর্ট এক্সপোর্ট করুন
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() =>
              exportToCSV(
                `report_${reportTab}`,
                ['ক্রমিক', 'নাম/নম্বর', 'তথ্য ১', 'তথ্য ২'],
                reportTab === 'courier'
                  ? courierData.map((c, idx) => [idx + 1, c.name, `মোট ${c.মোট}`, `ডেলিভারি ${c.ডেলিভারি}`])
                  : reportTab === 'inventory' || reportTab === 'stock'
                    ? products.map((p, idx) => [idx + 1, p.name, `স্টক ${p.stockQty}`, formatBDT(p.sellingPrice)])
                    : orders.map((o, idx) => [idx + 1, o.orderNumber, o.status, formatBDT(o.totalAmount)])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> CSV ডাউনলোড
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> প্রিন্ট / PDF
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        {allowedReportTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setReportTab(t.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              reportTab === t.key ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {reportTab === 'sales' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#07865F]" /> বিক্রয় সারসংক্ষেপ
            </h3>
            {!canViewFinancials ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <Lock className="w-6 h-6 mx-auto mb-2" /> আর্থিক রিপোর্ট দেখার অনুমতি নেই
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-slate-500">মোট অর্ডার</p>
                  <p className="text-xl font-bold font-mono-num">{orders.length}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-slate-500">মোট বিক্রয় মূল্য</p>
                  <p className="text-xl font-bold font-mono-num text-[#07865F]">{formatBDT(totalRevenue)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-slate-500">অপারেটিং খরচ</p>
                  <p className="text-xl font-bold font-mono-num text-red-600">{formatBDT(totalExpenses)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-slate-500">গড় অর্ডার ভ্যালু</p>
                  <p className="text-xl font-bold font-mono-num">
                    {formatBDT(orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <h3 className="text-sm font-bold mb-3">অর্ডার স্ট্যাটাস বিভাজন</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" outerRadius={80} label>
                    {statusData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {(reportTab === 'courier' || reportTab === 'delivery') && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="text-sm font-bold mb-4">কুরিয়ার অনুযায়ী ডেলিভারি বনাম ফেরত</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={courierData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="মোট" fill="#101A2E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ডেলিভারি" fill="#07865F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ফেরত" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {reportTab === 'statement' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr>
                <th className="py-3 px-4 font-semibold">ট্র্যাকিং কোড</th>
                <th className="py-3 px-3 font-semibold">কুরিয়ার</th>
                <th className="py-3 px-3 font-semibold">পাওয়ার কথা</th>
                <th className="py-3 px-3 font-semibold">পেয়েছি</th>
                <th className="py-3 px-4 font-semibold text-right">স্ট্যাটাস</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {parcels.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-mono-num font-bold">{p.trackingCode}</td>
                  <td className="py-2.5 px-3">{p.courier}</td>
                  <td className="py-2.5 px-3 font-mono-num">{formatBDT(p.expectedCod)}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold text-[#07865F]">{formatBDT(p.receivedCod)}</td>
                  <td className="py-2.5 px-4 text-right">{p.reconciliationStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reportTab === 'returns' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr>
                <th className="py-3 px-4 font-semibold">অর্ডার নম্বর</th>
                <th className="py-3 px-3 font-semibold">কাস্টমার</th>
                <th className="py-3 px-3 font-semibold">কুরিয়ার</th>
                <th className="py-3 px-4 font-semibold text-right">মূল্য</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {orders.filter((o) => o.status === 'Returned' || o.status === 'Lost').map((o) => (
                <tr key={o.id}>
                  <td className="py-2.5 px-4 font-mono-num font-bold text-red-600">{o.orderNumber}</td>
                  <td className="py-2.5 px-3">{o.customerName}</td>
                  <td className="py-2.5 px-3">{o.courierName || '-'}</td>
                  <td className="py-2.5 px-4 text-right font-mono-num">{formatBDT(o.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(reportTab === 'inventory' || reportTab === 'stock') && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr>
                <th className="py-3 px-4 font-semibold">প্রোডাক্ট</th>
                <th className="py-3 px-3 font-semibold">SKU</th>
                <th className="py-3 px-3 font-semibold">স্টক</th>
                <th className="py-3 px-3 font-semibold">বিক্রয়মূল্য</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-medium">{p.name}</td>
                  <td className="py-2.5 px-3 font-mono-num">{p.sku}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold">{p.stockQty}</td>
                  <td className="py-2.5 px-3 font-mono-num">{formatBDT(p.sellingPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reportTab === 'customers' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr>
                <th className="py-3 px-4 font-semibold">কাস্টমার</th>
                <th className="py-3 px-3 font-semibold">মোবাইল</th>
                <th className="py-3 px-3 font-semibold">মোট অর্ডার</th>
                <th className="py-3 px-3 font-semibold">মোট কেনাকাটা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-medium">{c.name}</td>
                  <td className="py-2.5 px-3 font-mono-num">{c.phone}</td>
                  <td className="py-2.5 px-3 font-mono-num">{c.totalOrders}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold text-[#07865F]">{formatBDT(c.totalSpent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
