import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Truck,
  Printer,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X,
  Filter,
  Columns3,
  ScanBarcode,
  Plus,
  Upload,
  Download,
  PackageCheck,
  UserCheck,
  Settings,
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
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import {
  CourierClaimRecord,
  CourierName,
  CourierParcel,
  Order,
  RiderTripRecord,
} from '../../types';
import { createSafeId, formatBDT, formatDateBD } from '../../lib/formatters';

interface DeliveryCourierPageProps {
  initialSection?: 'delivery' | 'returns' | 'accounts';
}

type DeliveryTabKey =
  | 'parcels'
  | 'pending_booking'
  | 'unbooked'
  | 'pickup_pending'
  | 'in_transit'
  | 'delivered'
  | 'issues'
  | 'packing_desk'
  | 'pickup_check'
  | 'rider_delivery';

const ISSUE_SUBTABS = [
  { id: 'delayed', label: 'দেরি হচ্ছে' },
  { id: 'no_update', label: 'অনেকদিন কোনো আপডেট নেই' },
  { id: 'likely_lost', label: 'হারিয়ে যেতে পারে' },
  { id: 'on_hold', label: 'হোল্ডে আছে' },
] as const;

const RETURN_REASONS = [
  'কাস্টমার ফোন ধরেনি',
  'ভুল ঠিকানা',
  'কাস্টমার নিতে চায়নি',
  'টাকা ছিল না',
  'প্রোডাক্ট পছন্দ হয়নি',
  'ডেলিভারিতে ক্ষতি হয়েছে',
  'সময়মতো ডেলিভারি হয়নি',
  'অন্যান্য',
];

const CLAIM_TYPES = [
  'হারিয়ে যাওয়া পার্সেল',
  'ক্ষতিগ্রস্ত পণ্য (Damaged)',
  'ভুল পণ্য ফেরত (Wrong Return)',
  'COD টাকা কম পাওয়া গেছে',
  'ডেলিভারি চার্জ বেশি কাটা হয়েছে',
  'ফেরত পার্সেল আসেনি',
  'আংশিক পণ্য মিসিং',
  'ডাবল চার্জ কাটা হয়েছে',
  'ভুল স্ট্যাটাস আপডেট',
  'অন্যান্য দাবি',
];

export const DeliveryCourierPage: React.FC<DeliveryCourierPageProps> = ({ initialSection = 'delivery' }) => {
  const { activeStore } = useAuth();
  const { orders, parcels, members, bookCourierParcel, updateOrderStatus, updateOrderFields, addTransaction } =
    useStoreData();
  const { showToast, confirmAction } = useToast();
  const [searchParams] = useSearchParams();

  const [section, setSection] = useState<'delivery' | 'returns' | 'accounts'>(initialSection);
  const [deliveryTab, setDeliveryTab] = useState<DeliveryTabKey>('pending_booking');
  const [issueSubTab, setIssueSubTab] = useState<'delayed' | 'no_update' | 'likely_lost' | 'on_hold'>('delayed');
  const [returnsTab, setReturnsTab] = useState<'coming' | 'at_risk' | 'received' | 'lost'>('coming');
  const [accountsTab, setAccountsTab] = useState<'reconcile' | 'claims'>('reconcile');
  const [reconcileSubTab, setReconcileSubTab] = useState<'due' | 'payments'>('due');

  const [selectedCourier, setSelectedCourier] = useState<CourierName>('Steadfast');
  const [bookingOrderId, setBookingOrderId] = useState<string | null>(null);
  const [labelParcel, setLabelParcel] = useState<CourierParcel | null>(null);
  const [reconcileParcel, setReconcileParcel] = useState<CourierParcel | null>(null);
  const [receivedInput, setReceivedInput] = useState('');

  // Filter Drawer & Columns
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filterCourier, setFilterCourier] = useState<string>('all');
  const [filterParcelStatus, setFilterParcelStatus] = useState<string>('all');
  const [filterReconStatus, setFilterReconStatus] = useState<string>('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    tracking: true,
    customer: true,
    courier: true,
    status: true,
    cod: true,
    label: true,
  });

  // Packing Desk & Pickup Check Scan State
  const [scanInput, setScanInput] = useState('');
  const [scannedOrderIds, setScannedOrderIds] = useState<string[]>([]);
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');

  // Rider Delivery Trips
  const [riderTrips, setRiderTrips] = useState<RiderTripRecord[]>([]);
  const [riderSubTab, setRiderSubTab] = useState<'today' | 'in_delivery' | 'cash_due' | 'settled'>('today');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [newTripRider, setNewTripRider] = useState('');
  const [newTripPhone, setNewTripPhone] = useState('');
  const [newTripParcels, setNewTripParcels] = useState('5');
  const [newTripExpected, setNewTripExpected] = useState('5000');

  // Returns Scan & Filter
  const [returnScanMode, setReturnScanMode] = useState(false);
  const [returnScanInput, setReturnScanInput] = useState('');
  const [returnFilterOpen, setReturnFilterOpen] = useState(false);
  const [returnFilterCourier, setReturnFilterCourier] = useState('all');
  const [returnFilterType, setReturnFilterType] = useState('all');
  const [returnFilterReason, setReturnFilterReason] = useState('all');
  const [returnRestockAuto, setReturnRestockAuto] = useState(true);

  // Courier Payment CSV Upload & Claims
  const [paymentUploadMode, setPaymentUploadMode] = useState(false);
  const [csvCourier, setCsvCourier] = useState<CourierName>('Steadfast');
  const [csvPreviewRows, setCsvPreviewRows] = useState<Array<{ tracking: string; received: number; matchedParcel?: CourierParcel }>>([]);
  const [claims, setClaims] = useState<CourierClaimRecord[]>([]);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimType, setClaimType] = useState(CLAIM_TYPES[0]);
  const [claimCourier, setClaimCourier] = useState<CourierName>('Steadfast');
  const [claimTracking, setClaimTracking] = useState('');
  const [claimAmount, setClaimAmount] = useState('');
  const [claimAssignee, setClaimAssignee] = useState('');
  const [claimNote, setClaimNote] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (!t) return;
    if (section === 'delivery') {
      setDeliveryTab(t as DeliveryTabKey);
    } else if (section === 'returns' && ['coming', 'at_risk', 'received', 'lost'].includes(t)) {
      setReturnsTab(t as typeof returnsTab);
    } else if (section === 'accounts' && ['reconcile', 'claims'].includes(t)) {
      setAccountsTab(t as typeof accountsTab);
    }
  }, [searchParams, section]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'rider_trips'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setRiderTrips(snap.docs.map((d) => d.data() as RiderTripRecord)),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'courier_claims'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setClaims(snap.docs.map((d) => d.data() as CourierClaimRecord)),
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [activeStore?.id]);

  const pendingBookingOrders = useMemo(
    () => orders.filter((o) => ['Confirmed', 'Processing', 'Ready to Ship', 'Packed'].includes(o.status)),
    [orders]
  );

  const returnedOrders = useMemo(() => orders.filter((o) => o.status === 'Returned'), [orders]);

  const filteredParcels = useMemo(() => {
    return parcels.filter((p) => {
      if (filterCourier !== 'all' && p.courier !== filterCourier) return false;
      if (filterParcelStatus !== 'all' && p.status !== filterParcelStatus) return false;
      if (filterReconStatus !== 'all' && p.reconciliationStatus !== filterReconStatus) return false;
      if (filterDateFrom && p.createdAt) {
        const d = p.createdAt.toDate().toISOString().slice(0, 10);
        if (d < filterDateFrom) return false;
      }
      if (filterDateTo && p.createdAt) {
        const d = p.createdAt.toDate().toISOString().slice(0, 10);
        if (d > filterDateTo) return false;
      }
      if (deliveryTab === 'pickup_pending') return p.status === 'Booked' || p.status === 'Pickup Pending';
      if (deliveryTab === 'in_transit') return p.status === 'In Transit';
      if (deliveryTab === 'delivered') return p.status === 'Delivered';
      if (deliveryTab === 'issues') return p.status === 'Issue';
      return true;
    });
  }, [parcels, deliveryTab, filterCourier, filterParcelStatus, filterReconStatus, filterDateFrom, filterDateTo]);

  const codStats = useMemo(() => {
    const totalExpected = parcels.reduce((s, p) => s + p.expectedCod, 0);
    const totalReceived = parcels.reduce((s, p) => s + p.receivedCod, 0);
    const pendingDue = parcels
      .filter((p) => p.reconciliationStatus === 'pending')
      .reduce((s, p) => s + p.expectedCod, 0);
    const shortTotal = parcels
      .filter((p) => p.reconciliationStatus === 'short')
      .reduce((s, p) => s + Math.max(0, p.expectedCod - p.receivedCod), 0);
    return { totalExpected, totalReceived, pendingDue, shortTotal };
  }, [parcels]);

  const handleBookSingle = async (ord: Order) => {
    setBookingOrderId(ord.id);
    try {
      const pcl = await bookCourierParcel(ord, selectedCourier);
      showToast(
        `${selectedCourier}-এ পার্সেল বুক হয়েছে!`,
        'success',
        `ট্র্যাকিং: ${pcl.trackingCode} (${pcl.mode === 'demo' ? 'Demo Mode' : 'Live API'})`
      );
    } catch (err) {
      showToast('বুকিং ব্যর্থ হয়েছে', 'error', err instanceof Error ? err.message : '');
    } finally {
      setBookingOrderId(null);
    }
  };

  const handleSyncParcelStatus = async (pcl: CourierParcel, nextStatus: CourierParcel['status']) => {
    if (!activeStore) return;
    await updateDoc(doc(db, 'stores', activeStore.id, 'courier_parcels', pcl.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const ord = orders.find((o) => o.id === pcl.orderId);
    if (ord) {
      if (nextStatus === 'Delivered') await updateOrderStatus(ord, 'Delivered');
      else if (nextStatus === 'In Transit') await updateOrderStatus(ord, 'In Transit');
      else if (nextStatus === 'Returned') await updateOrderStatus(ord, 'Returned');
    }
    showToast(`পার্সেল স্ট্যাটাস "${nextStatus}" আপডেট হয়েছে।`, 'success');
  };

  const handleScanBarcode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim().toLowerCase();
    if (!code) return;
    const match = orders.find(
      (o) =>
        o.orderNumber.toLowerCase() === code ||
        o.orderNumber.replace('#', '').toLowerCase() === code ||
        (o.trackingCode || '').toLowerCase() === code
    );
    if (!match) {
      showToast('এই অর্ডার বা ট্র্যাকিং কোড খুঁজে পাওয়া যায়নি।', 'error');
      return;
    }
    if (!scannedOrderIds.includes(match.id)) {
      setScannedOrderIds((prev) => [match.id, ...prev]);
    }
    setScanInput('');
    showToast(`${match.orderNumber} স্ক্যান হয়েছে`, 'success');
  };

  const handleCompleteScanBatch = async (mode: 'packing' | 'pickup') => {
    if (scannedOrderIds.length === 0) return;
    const nowIso = new Date().toISOString();
    for (const oid of scannedOrderIds) {
      const ord = orders.find((o) => o.id === oid);
      if (!ord) continue;
      if (mode === 'packing') {
        await updateOrderFields(ord.id, { packedAt: nowIso });
        await updateOrderStatus(ord, 'Packed');
      } else {
        await updateOrderFields(ord.id, {
          pickedUpAt: nowIso,
          courierNote: riderName ? `রাইডার: ${riderName} (${riderPhone})` : ord.courierNote,
        });
        await updateOrderStatus(ord, 'Picked Up');
      }
    }
    showToast(
      mode === 'packing'
        ? `${scannedOrderIds.length}টি অর্ডার প্যাক হয়েছে মার্ক করা হয়েছে।`
        : `${scannedOrderIds.length}টি পার্সেল পিকআপ সম্পন্ন হয়েছে।`,
      'success'
    );
    setScannedOrderIds([]);
    setRiderName('');
    setRiderPhone('');
  };

  const handleCreateRiderTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !newTripRider.trim()) return;
    const id = createSafeId('trip');
    await setDoc(doc(db, 'stores', activeStore.id, 'rider_trips', id), {
      id,
      storeId: activeStore.id,
      tripCode: `TRP-${Date.now().toString().slice(-4)}`,
      riderName: newTripRider.trim(),
      riderPhone: newTripPhone.trim(),
      tripDate: new Date().toISOString().slice(0, 10),
      parcelCount: Number(newTripParcels) || 1,
      expectedCod: Number(newTripExpected) || 0,
      collectedCash: 0,
      status: 'in_delivery',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setTripModalOpen(false);
    setNewTripRider('');
    setNewTripPhone('');
    showToast('নতুন রাইডার ডেলিভারি ট্রিপ তৈরি হয়েছে!', 'success');
  };

  const handleAdvanceTrip = async (trip: RiderTripRecord, nextStatus: RiderTripRecord['status']) => {
    if (!activeStore) return;
    await updateDoc(doc(db, 'stores', activeStore.id, 'rider_trips', trip.id), {
      status: nextStatus,
      collectedCash: nextStatus === 'settled' ? trip.expectedCod : trip.collectedCash,
      updatedAt: serverTimestamp(),
    });
    showToast('ট্রিপের অবস্থা আপডেট হয়েছে।', 'success');
  };

  const handleScanReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = returnScanInput.trim().toLowerCase();
    if (!q) return;
    const ord = orders.find(
      (o) =>
        o.orderNumber.toLowerCase() === q ||
        o.orderNumber.replace('#', '').toLowerCase() === q ||
        (o.trackingCode || '').toLowerCase() === q
    );
    if (!ord) {
      showToast('অর্ডার বা ট্র্যাকিং কোড পাওয়া যায়নি।', 'error');
      return;
    }
    await updateOrderFields(ord.id, {
      returnType: 'বুঝে নেওয়া হয়েছে',
      returnReason: ord.returnReason || 'কুরিয়ার থেকে ফেরত বুঝে নেওয়া হয়েছে',
    });
    if (returnRestockAuto || ord.status !== 'Returned') {
      await updateOrderStatus(ord, 'Returned');
    }
    setReturnScanInput('');
    showToast(`${ord.orderNumber} ফেরত বুঝে নেওয়া হয়েছে!`, 'success');
  };

  const handleSaveReconciliation = async () => {
    if (!activeStore || !reconcileParcel) return;
    const received = Number(receivedInput) || 0;
    const diff = received - reconcileParcel.expectedCod;
    const recStatus: CourierParcel['reconciliationStatus'] =
      diff === 0 ? 'matched' : diff < 0 ? 'short' : 'excess';

    await updateDoc(doc(db, 'stores', activeStore.id, 'courier_parcels', reconcileParcel.id), {
      receivedCod: received,
      reconciliationStatus: recStatus,
      updatedAt: serverTimestamp(),
    });

    if (received > 0) {
      await addTransaction({
        type: 'cod_settlement',
        category: `${reconcileParcel.courier} COD সেটেলমেন্ট`,
        amount: received,
        description: `ট্র্যাকিং ${reconcileParcel.trackingCode}`,
        referenceId: reconcileParcel.id,
        date: new Date().toISOString().slice(0, 10),
      });
    }

    setReconcileParcel(null);
    showToast('COD টাকা মেলানো সেভ হয়েছে।', 'success');
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'tracking_code,received_amount',
      ...parcels.slice(0, 5).map((p) => `${p.trackingCode},${p.expectedCod}`),
      ...(parcels.length === 0 ? ['SF-DEMO-1001,1250', 'SF-DEMO-1002,890'] : []),
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `courier_payment_sample_${csvCourier.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadPaymentCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: Array<{ tracking: string; received: number; matchedParcel?: CourierParcel }> = [];
    lines.slice(1).forEach((line) => {
      const [trk, amt] = line.split(',').map((s) => s.trim());
      if (!trk) return;
      const matchedParcel = parcels.find((p) => p.trackingCode.toLowerCase() === trk.toLowerCase());
      parsed.push({ tracking: trk, received: Number(amt) || 0, matchedParcel });
    });
    setCsvPreviewRows(parsed);
    if (parsed.length === 0) showToast('CSV ফাইলে সঠিক কলাম পাওয়া যায়নি।', 'error');
  };

  const handleConfirmCsvMatch = async () => {
    if (!activeStore) return;
    let count = 0;
    for (const row of csvPreviewRows) {
      if (!row.matchedParcel) continue;
      const p = row.matchedParcel;
      const diff = row.received - p.expectedCod;
      const recStatus: CourierParcel['reconciliationStatus'] =
        diff === 0 ? 'matched' : diff < 0 ? 'short' : 'excess';
      await updateDoc(doc(db, 'stores', activeStore.id, 'courier_parcels', p.id), {
        receivedCod: row.received,
        reconciliationStatus: recStatus,
        updatedAt: serverTimestamp(),
      });
      if (row.received > 0) {
        await addTransaction({
          type: 'cod_settlement',
          category: `${p.courier} CSV সেটেলমেন্ট`,
          amount: row.received,
          description: `ট্র্যাকিং ${p.trackingCode}`,
          referenceId: p.id,
          date: new Date().toISOString().slice(0, 10),
        });
      }
      count++;
    }
    setCsvPreviewRows([]);
    setPaymentUploadMode(false);
    showToast(`${count}টি পার্সেলের পেমেন্ট মিলানো সম্পন্ন হয়েছে!`, 'success');
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    const id = createSafeId('clm');
    const claimNumber = `#CLM-${Date.now().toString().slice(-4)}`;
    await setDoc(doc(db, 'stores', activeStore.id, 'courier_claims', id), {
      id,
      storeId: activeStore.id,
      claimNumber,
      claimType,
      courier: claimCourier,
      trackingCode: claimTracking.trim(),
      amount: Number(claimAmount) || 0,
      assignee: claimAssignee.trim(),
      status: 'open',
      note: claimNote.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setClaimModalOpen(false);
    setClaimTracking('');
    setClaimAmount('');
    setClaimNote('');
    showToast(`নতুন দাবি ${claimNumber} তৈরি হয়েছে!`, 'success');
  };

  const handleClaimShortage = async (pcl: CourierParcel) => {
    if (!activeStore) return;
    const ok = await confirmAction({
      title: 'কুরিয়ার দাবি (Claim) সাবমিট করবেন?',
      message: `${pcl.courier} পার্সেল ${pcl.trackingCode}-এ ${formatBDT(pcl.expectedCod - pcl.receivedCod)} ঘাটতির জন্য দাবি রেকর্ড করবেন?`,
    });
    if (!ok) return;
    await updateDoc(doc(db, 'stores', activeStore.id, 'courier_parcels', pcl.id), {
      reconciliationStatus: 'claimed',
      updatedAt: serverTimestamp(),
    });
    const cid = createSafeId('clm');
    await setDoc(doc(db, 'stores', activeStore.id, 'courier_claims', cid), {
      id: cid,
      storeId: activeStore.id,
      claimNumber: `#CLM-${Date.now().toString().slice(-4)}`,
      claimType: 'COD টাকা কম পাওয়া গেছে',
      courier: pcl.courier,
      trackingCode: pcl.trackingCode,
      amount: Math.max(0, pcl.expectedCod - pcl.receivedCod),
      status: 'submitted',
      note: `অর্ডার ${pcl.orderNumber} থেকে স্বয়ংক্রিয় দাবি`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    showToast('ঘাটতি দাবি (Claim) রেকর্ড হয়েছে।', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Top Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
          <button
            type="button"
            onClick={() => setSection('delivery')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              section === 'delivery' ? 'bg-[#07865F] text-white' : 'text-slate-600'
            }`}
          >
            ডেলিভারি ও পার্সেল বুকিং
          </button>
          <button
            type="button"
            onClick={() => setSection('returns')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              section === 'returns' ? 'bg-[#07865F] text-white' : 'text-slate-600'
            }`}
          >
            ফেরত ({returnedOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('accounts')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
              section === 'accounts' ? 'bg-[#07865F] text-white' : 'text-slate-600'
            }`}
          >
            কুরিয়ার হিসাব (COD)
          </button>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/dashboard/courier-settings"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:border-[#07865F]"
          >
            <Settings className="w-3.5 h-3.5 text-[#07865F]" /> কুরিয়ার সেটিংস
          </Link>
        </div>
      </div>

      {section === 'delivery' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ['parcels', `সব পার্সেল (${parcels.length})`],
                ['pending_booking', `বুকিং বাকি (${pendingBookingOrders.length})`],
                ['unbooked', `বুকিং হয়নি (${orders.filter((o) => o.status === 'Confirmed').length})`],
                ['pickup_pending', `পিকআপ বাকি (${parcels.filter((p) => p.status === 'Booked' || p.status === 'Pickup Pending').length})`],
                ['in_transit', `পথে আছে (${parcels.filter((p) => p.status === 'In Transit').length})`],
                ['delivered', `ডেলিভারি হয়েছে (${parcels.filter((p) => p.status === 'Delivered').length})`],
                ['issues', `ডেলিভারি সমস্যা (${parcels.filter((p) => p.status === 'Issue').length})`],
                ['packing_desk', 'প্যাকিং ডেস্ক'],
                ['pickup_check', 'পিকআপ চেক'],
                ['rider_delivery', 'রাইডার ডেলিভারি'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDeliveryTab(id as DeliveryTabKey)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    deliveryTab === id ? 'bg-emerald-50 text-[#07865F] border border-[#07865F]/30' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold bg-white hover:bg-slate-50"
              >
                <Filter className="w-3.5 h-3.5" /> ফিল্টার
              </button>
              <button
                type="button"
                onClick={() => setColMenuOpen(!colMenuOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold bg-white hover:bg-slate-50"
              >
                <Columns3 className="w-3.5 h-3.5" /> কলাম
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 top-10 z-20 w-44 bg-white border border-[#E5E7EB] rounded-xl shadow-lg p-3 space-y-2 text-xs">
                  <p className="font-bold text-slate-700">কলাম দেখান</p>
                  {(
                    [
                      ['tracking', 'ট্র্যাকিং কোড'],
                      ['customer', 'অর্ডার ও কাস্টমার'],
                      ['courier', 'কুরিয়ার'],
                      ['status', 'স্ট্যাটাস সিঙ্ক'],
                      ['cod', 'COD পরিমাণ'],
                      ['label', 'লেবেল'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visibleCols[k]}
                        onChange={(e) => setVisibleCols((prev) => ({ ...prev, [k]: e.target.checked }))}
                        className="accent-[#07865F]"
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              )}

              <select
                value={selectedCourier}
                onChange={(e) => setSelectedCourier(e.target.value as CourierName)}
                className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold bg-white"
              >
                {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Packing Desk & Pickup Check Barcode Scan Workbench */}
          {(deliveryTab === 'packing_desk' || deliveryTab === 'pickup_check') && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <ScanBarcode className="w-4 h-4 text-[#07865F]" />
                    {deliveryTab === 'packing_desk' ? 'প্যাকিং ডেস্ক স্ক্যানার' : 'কুরিয়ার পিকআপ চেক স্ক্যানার'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    বারকোড স্ক্যানার দিয়ে লেবেল স্ক্যান করুন অথবা অর্ডার নম্বর লিখে Enter চাপুন
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="px-3 py-1.5 bg-emerald-50 text-[#07865F] rounded-lg font-bold font-mono-num">
                    স্ক্যান হয়েছে: {scannedOrderIds.length}টি
                  </span>
                </div>
              </div>

              <form onSubmit={handleScanBarcode} className="flex gap-2">
                <input
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="লেবেল স্ক্যান করুন, বা অর্ডার নম্বর লিখে Enter চাপুন (যেমন: ORD-101)..."
                  className="flex-1 px-4 py-2.5 border-2 border-[#07865F]/40 focus:border-[#07865F] rounded-lg text-xs font-mono-num focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-[#07865F] text-white text-xs font-bold rounded-lg"
                >
                  যোগ করুন
                </button>
              </form>

              {deliveryTab === 'pickup_check' && (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <input
                    value={riderName}
                    onChange={(e) => setRiderName(e.target.value)}
                    placeholder="কুরিয়ার রাইডারের নাম (যেমন: মোঃ হাসান)"
                    className="px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                  <input
                    value={riderPhone}
                    onChange={(e) => setRiderPhone(e.target.value)}
                    placeholder="রাইডারের মোবাইল নম্বর (01XXXXXXXXX)"
                    className="px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              )}

              {scannedOrderIds.length > 0 && (
                <div className="space-y-2">
                  <div className="border border-[#E5E7EB] rounded-lg divide-y divide-[#E5E7EB] text-xs">
                    {scannedOrderIds.map((id) => {
                      const ord = orders.find((o) => o.id === id);
                      if (!ord) return null;
                      return (
                        <div key={id} className="p-3 flex items-center justify-between">
                          <div>
                            <span className="font-mono-num font-bold text-[#07865F]">{ord.orderNumber}</span>
                            <span className="mx-2 text-slate-300">|</span>
                            <span className="font-semibold">{ord.customerName}</span>
                            <span className="text-slate-400 ml-2 font-mono-num">{ord.customerPhone}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setScannedOrderIds((prev) => prev.filter((x) => x !== id))}
                            className="text-red-500 hover:underline"
                          >
                            বাদ দিন
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleCompleteScanBatch(deliveryTab === 'packing_desk' ? 'packing' : 'pickup')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#07865F] text-white text-xs font-bold rounded-lg"
                    >
                      <PackageCheck className="w-4 h-4" />
                      {deliveryTab === 'packing_desk' ? 'প্যাক হয়েছে নিশ্চিত করুন' : 'পিকআপ শেষ করুন'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Rider Delivery Trips */}
          {deliveryTab === 'rider_delivery' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['today', 'আজ'],
                      ['in_delivery', 'ডেলিভারিতে আছে'],
                      ['cash_due', 'টাকা বাকি'],
                      ['settled', 'হিসাব শেষ'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setRiderSubTab(k)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        riderSubTab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTripModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                >
                  <Plus className="w-4 h-4" /> নতুন ডেলিভারি ট্রিপ
                </button>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                {riderTrips.filter((t) => riderSubTab === 'today' || t.status === riderSubTab).length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    <UserCheck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    এই বিভাগে কোনো রাইডার ট্রিপ নেই
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500">
                        <tr>
                          <th className="py-3 px-4">ট্রিপ কোড</th>
                          <th className="py-3 px-4">রাইডার</th>
                          <th className="py-3 px-4">তারিখ</th>
                          <th className="py-3 px-4">পার্সেল</th>
                          <th className="py-3 px-4">আদায়যোগ্য COD</th>
                          <th className="py-3 px-4">অবস্থা</th>
                          <th className="py-3 px-4 text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {riderTrips
                          .filter((t) => riderSubTab === 'today' || t.status === riderSubTab)
                          .map((trip) => (
                            <tr key={trip.id}>
                              <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{trip.tripCode}</td>
                              <td className="py-3 px-4">
                                <p className="font-semibold">{trip.riderName}</p>
                                {trip.riderPhone && <p className="font-mono-num text-slate-400">{trip.riderPhone}</p>}
                              </td>
                              <td className="py-3 px-4 font-mono-num">{trip.tripDate}</td>
                              <td className="py-3 px-4 font-mono-num font-bold">{trip.parcelCount}টি</td>
                              <td className="py-3 px-4 font-mono-num font-bold">{formatBDT(trip.expectedCod)}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    trip.status === 'settled'
                                      ? 'bg-emerald-50 text-[#07865F]'
                                      : trip.status === 'cash_due'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-sky-50 text-sky-700'
                                  }`}
                                >
                                  {trip.status === 'settled'
                                    ? 'হিসাব শেষ'
                                    : trip.status === 'cash_due'
                                      ? 'টাকা বাকি'
                                      : 'ডেলিভারিতে আছে'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right space-x-2">
                                {trip.status === 'in_delivery' && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdvanceTrip(trip, 'cash_due')}
                                    className="px-2.5 py-1 bg-amber-50 text-amber-700 font-semibold rounded"
                                  >
                                    টাকা বাকি মার্ক
                                  </button>
                                )}
                                {trip.status !== 'settled' && (
                                  <button
                                    type="button"
                                    onClick={() => handleAdvanceTrip(trip, 'settled')}
                                    className="px-2.5 py-1 bg-[#07865F] text-white font-semibold rounded"
                                  >
                                    হিসাব শেষ করুন
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Delivery Issues 4 Sub-tabs */}
          {deliveryTab === 'issues' && (
            <div className="flex flex-wrap gap-2">
              {ISSUE_SUBTABS.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setIssueSubTab(it.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    issueSubTab === it.id ? 'bg-amber-600 text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
                  }`}
                >
                  {it.label}
                </button>
              ))}
            </div>
          )}

          {(deliveryTab === 'pending_booking' || deliveryTab === 'unbooked' || deliveryTab === 'packing_desk') && (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              {pendingBookingOrders.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  {deliveryTab === 'packing_desk'
                    ? 'প্যাকিংয়ের জন্য কোনো কনফার্মড অর্ডার নেই।'
                    : 'বুকিংয়ের জন্য কোনো কনফার্মড অর্ডার বাকি নেই।'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                      <tr>
                        <th className="py-3 px-4">অর্ডার</th>
                        <th className="py-3 px-4">কাস্টমার ও ঠিকানা</th>
                        <th className="py-3 px-4">অবস্থা</th>
                        <th className="py-3 px-4">COD পরিমাণ</th>
                        <th className="py-3 px-4 text-right">বুকিং</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {pendingBookingOrders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-3 px-4 font-mono-num font-bold text-xs text-[#07865F]">{ord.orderNumber}</td>
                          <td className="py-3 px-4 text-xs">
                            <p className="font-semibold">{ord.customerName} · {ord.customerPhone}</p>
                            <p className="text-slate-500">{ord.address} ({ord.district})</p>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className="px-2 py-0.5 bg-slate-100 rounded font-semibold">{ord.status}</span>
                          </td>
                          <td className="py-3 px-4 font-mono-num font-bold text-xs">
                            {formatBDT(ord.totalAmount - (ord.advancePaid || 0))}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={bookingOrderId === ord.id}
                              onClick={() => handleBookSingle(ord)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              {bookingOrderId === ord.id ? 'বুক হচ্ছে...' : `${selectedCourier}-এ বুক করুন`}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {deliveryTab !== 'pending_booking' &&
            deliveryTab !== 'unbooked' &&
            deliveryTab !== 'packing_desk' &&
            deliveryTab !== 'rider_delivery' && (
              <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                      <tr>
                        {visibleCols.tracking && <th className="py-3 px-4">ট্র্যাকিং কোড</th>}
                        {visibleCols.customer && <th className="py-3 px-4">অর্ডার ও কাস্টমার</th>}
                        {visibleCols.courier && <th className="py-3 px-4">কুরিয়ার</th>}
                        {visibleCols.status && <th className="py-3 px-4">স্ট্যাটাস সিঙ্ক</th>}
                        {visibleCols.cod && <th className="py-3 px-4 text-right">COD</th>}
                        {visibleCols.label && <th className="py-3 px-4 text-right">লেবেল</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {filteredParcels.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                            এই ফিল্টার অনুযায়ী কোনো পার্সেল পাওয়া যায়নি
                          </td>
                        </tr>
                      ) : (
                        filteredParcels.map((pcl) => (
                          <tr key={pcl.id}>
                            {visibleCols.tracking && (
                              <td className="py-3 px-4">
                                <p className="font-mono-num font-bold text-xs text-[#07865F]">{pcl.trackingCode}</p>
                                <p className="text-[10px] text-slate-400">{pcl.mode === 'demo' ? 'Demo Mode' : 'Live'}</p>
                              </td>
                            )}
                            {visibleCols.customer && (
                              <td className="py-3 px-4 text-xs">
                                <p className="font-semibold">{pcl.orderNumber} · {pcl.recipientName}</p>
                                <p className="text-slate-400 font-mono-num">{pcl.recipientPhone}</p>
                              </td>
                            )}
                            {visibleCols.courier && <td className="py-3 px-4 text-xs font-semibold">{pcl.courier}</td>}
                            {visibleCols.status && (
                              <td className="py-3 px-4">
                                <select
                                  value={pcl.status}
                                  onChange={(e) => handleSyncParcelStatus(pcl, e.target.value as CourierParcel['status'])}
                                  className="px-2 py-1 border border-[#E5E7EB] rounded text-xs bg-white"
                                >
                                  {['Booked', 'Pickup Pending', 'In Transit', 'Delivered', 'Issue', 'Returned', 'Cancelled'].map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                </select>
                              </td>
                            )}
                            {visibleCols.cod && (
                              <td className="py-3 px-4 text-right font-mono-num text-xs font-bold">{formatBDT(pcl.expectedCod)}</td>
                            )}
                            {visibleCols.label && (
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setLabelParcel(pcl)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:bg-slate-50"
                                >
                                  <Printer className="w-3.5 h-3.5" /> লেবেল
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
        </>
      )}

      {section === 'returns' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['coming', 'ফেরত আসছে'],
                  ['at_risk', 'হারিয়ে যেতে পারে'],
                  ['received', 'বুঝে নেওয়া হয়েছে'],
                  ['lost', 'হারিয়ে গেছে'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setReturnsTab(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    returnsTab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReturnFilterOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                <Filter className="w-3.5 h-3.5" /> ফিল্টার
              </button>
              <button
                type="button"
                onClick={() => setReturnScanMode(!returnScanMode)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  returnScanMode ? 'bg-[#172033] text-white' : 'bg-[#07865F] text-white'
                }`}
              >
                <ScanBarcode className="w-3.5 h-3.5" /> + ফেরত বুঝে নিন
              </button>
            </div>
          </div>

          {returnScanMode && (
            <form onSubmit={handleScanReturn} className="bg-white border-2 border-[#07865F]/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#07865F]">রিটার্ন পার্সেল স্ক্যান করে বুঝে নিন</h4>
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={returnRestockAuto}
                    onChange={(e) => setReturnRestockAuto(e.target.checked)}
                    className="accent-[#07865F]"
                  />
                  <span>স্বয়ংক্রিয়ভাবে ইনভেন্টরি স্টকে যোগ করুন</span>
                </label>
              </div>
              <div className="flex gap-2">
                <input
                  value={returnScanInput}
                  onChange={(e) => setReturnScanInput(e.target.value)}
                  placeholder="ফেরত আসা পার্সেলের ট্র্যাকিং কোড বা অর্ডার নম্বর স্ক্যান করুন..."
                  className="flex-1 px-3 py-2 border border-[#E5E7EB] rounded-lg text-xs font-mono-num"
                />
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white text-xs font-bold rounded-lg">
                  বুঝে নিন
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-sm font-bold">ফেরত আসা অর্ডার ও রিটার্ন ম্যানেজমেন্ট</h3>
            </div>
            {(() => {
              const baseReturns =
                returnsTab === 'lost'
                  ? orders.filter((o) => o.status === 'Lost')
                  : returnsTab === 'at_risk'
                    ? orders.filter((o) => o.status === 'Returned' && !o.stockDeducted)
                    : returnsTab === 'received'
                      ? orders.filter((o) => o.status === 'Returned' && o.returnType === 'বুঝে নেওয়া হয়েছে')
                      : returnedOrders;
              const filteredReturns = baseReturns.filter((o) => {
                if (returnFilterCourier !== 'all' && o.courierName !== returnFilterCourier) return false;
                if (returnFilterType !== 'all' && o.returnType !== returnFilterType) return false;
                if (returnFilterReason !== 'all' && o.returnReason !== returnFilterReason) return false;
                return true;
              });
              if (filteredReturns.length === 0) {
                return (
                  <div className="p-10 text-center text-xs text-slate-500">
                    এই বিভাগে কোনো রিটার্ন বা হারানো অর্ডার নেই।
                  </div>
                );
              }
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                      <tr>
                        <th className="py-3 px-4">অর্ডার</th>
                        <th className="py-3 px-4">কাস্টমার</th>
                        <th className="py-3 px-4">কুরিয়ার</th>
                        <th className="py-3 px-4">কারণ</th>
                        <th className="py-3 px-4">মোট টাকা</th>
                        <th className="py-3 px-4">তারিখ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {filteredReturns.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 px-4 font-mono-num font-bold text-xs text-red-600">{o.orderNumber}</td>
                          <td className="py-3 px-4 text-xs">{o.customerName} · {o.district}</td>
                          <td className="py-3 px-4 text-xs">{o.courierName || '-'}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{o.returnReason || 'উল্লেখ নেই'}</td>
                          <td className="py-3 px-4 font-mono-num text-xs font-semibold">{formatBDT(o.totalAmount)}</td>
                          <td className="py-3 px-4 text-xs text-slate-500">{formatDateBD(o.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {section === 'accounts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['reconcile', 'টাকা মেলানো'],
                  ['claims', `দাবি (${claims.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAccountsTab(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    accountsTab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {accountsTab === 'reconcile' ? (
                <button
                  type="button"
                  onClick={() => setPaymentUploadMode(!paymentUploadMode)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                >
                  <Upload className="w-3.5 h-3.5" /> + পেমেন্ট ফাইল আপলোড করুন
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setClaimModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" /> + নতুন দাবি
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">মোট COD পাওনা</p>
              <p className="text-xl font-bold font-mono-num mt-1">{formatBDT(codStats.totalExpected)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">পেমেন্ট পাওয়া গেছে</p>
              <p className="text-xl font-bold font-mono-num text-[#07865F] mt-1">{formatBDT(codStats.totalReceived)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">পেমেন্ট বাকি</p>
              <p className="text-xl font-bold font-mono-num text-amber-600 mt-1">{formatBDT(codStats.pendingDue)}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs text-slate-500">কম এসেছে (ঘাটতি)</p>
              <p className="text-xl font-bold font-mono-num text-red-600 mt-1">{formatBDT(codStats.shortTotal)}</p>
            </div>
          </div>

          {accountsTab === 'reconcile' && paymentUploadMode && (
            <div className="bg-white border-2 border-[#07865F]/30 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">কুরিয়ার পেমেন্ট CSV ফাইল দিয়ে স্বয়ংক্রিয় মেলানো</h3>
                  <p className="text-slate-500 mt-0.5">কুরিয়ার ড্যাশবোর্ড থেকে ডাউনলোড করা পেমেন্ট শীট আপলোড করুন</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#07865F]" /> নমুনা ফাইল নামান
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={csvCourier}
                  onChange={(e) => setCsvCourier(e.target.value as CourierName)}
                  className="px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white font-semibold"
                >
                  {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleUploadPaymentCsv}
                  className="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-[#07865F] file:font-semibold"
                />
              </div>

              {csvPreviewRows.length > 0 && (
                <div className="space-y-3">
                  <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                        <tr>
                          <th className="py-2 px-3">ট্র্যাকিং কোড</th>
                          <th className="py-2 px-3">ফাইলে প্রাপ্ত টাকা</th>
                          <th className="py-2 px-3">ম্যাচিং অবস্থা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {csvPreviewRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-mono-num font-bold">{row.tracking}</td>
                            <td className="py-2 px-3 font-mono-num">{formatBDT(row.received)}</td>
                            <td className="py-2 px-3">
                              {row.matchedParcel ? (
                                <span className="text-[#07865F] font-semibold">
                                  ম্যাচড ({row.matchedParcel.orderNumber})
                                </span>
                              ) : (
                                <span className="text-red-500">পার্সেল খুঁজে পাওয়া যায়নি</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvPreviewRows([])}
                      className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg"
                    >
                      রিসেট
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCsvMatch}
                      className="px-4 py-1.5 bg-[#07865F] text-white font-bold rounded-lg"
                    >
                      সবগুলো মিলিয়ে সেভ করুন
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {accountsTab === 'reconcile' ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReconcileSubTab('due')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      reconcileSubTab === 'due' ? 'bg-emerald-50 text-[#07865F]' : 'text-slate-500'
                    }`}
                  >
                    কুরিয়ারের কাছে পাওনা
                  </button>
                  <button
                    type="button"
                    onClick={() => setReconcileSubTab('payments')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      reconcileSubTab === 'payments' ? 'bg-emerald-50 text-[#07865F]' : 'text-slate-500'
                    }`}
                  >
                    কুরিয়ারের পেমেন্ট
                  </button>
                </div>
                <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> Expected বনাম Received তুলনা
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                    <tr>
                      <th className="py-3 px-4">অর্ডার / ট্র্যাকিং</th>
                      <th className="py-3 px-4">কুরিয়ার</th>
                      <th className="py-3 px-4 text-right">পাওয়ার কথা</th>
                      <th className="py-3 px-4 text-right">পেয়েছি</th>
                      <th className="py-3 px-4">অবস্থা</th>
                      <th className="py-3 px-4 text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {parcels
                      .filter((pcl) =>
                        reconcileSubTab === 'payments'
                          ? pcl.reconciliationStatus !== 'pending'
                          : pcl.reconciliationStatus === 'pending' || pcl.reconciliationStatus === 'short'
                      )
                      .map((pcl) => {
                        const diff = pcl.receivedCod - pcl.expectedCod;
                        return (
                          <tr key={pcl.id}>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-mono-num font-bold">{pcl.orderNumber}</p>
                              <p className="text-slate-400 font-mono-num">{pcl.trackingCode}</p>
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold">{pcl.courier}</td>
                            <td className="py-3 px-4 text-right font-mono-num text-xs">{formatBDT(pcl.expectedCod)}</td>
                            <td className="py-3 px-4 text-right font-mono-num text-xs font-bold">{formatBDT(pcl.receivedCod)}</td>
                            <td className="py-3 px-4 text-xs">
                              {pcl.reconciliationStatus === 'matched' && (
                                <span className="inline-flex items-center gap-1 text-[#07865F] font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> মিলেছে
                                </span>
                              )}
                              {pcl.reconciliationStatus === 'short' && (
                                <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                                  <AlertTriangle className="w-3.5 h-3.5" /> কম ({formatBDT(Math.abs(diff))})
                                </span>
                              )}
                              {pcl.reconciliationStatus === 'claimed' && (
                                <span className="text-amber-700 font-semibold">দাবি করা হয়েছে</span>
                              )}
                              {pcl.reconciliationStatus === 'pending' && <span className="text-slate-500">অপেক্ষমাণ</span>}
                              {pcl.reconciliationStatus === 'excess' && (
                                <span className="text-sky-700 font-semibold">বেশি (+{formatBDT(diff)})</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReconcileParcel(pcl);
                                  setReceivedInput(String(pcl.receivedCod || pcl.expectedCod));
                                }}
                                className="px-2.5 py-1 bg-[#07865F] text-white text-xs font-semibold rounded"
                              >
                                টাকা মেলান
                              </button>
                              {pcl.reconciliationStatus === 'short' && (
                                <button
                                  type="button"
                                  onClick={() => handleClaimShortage(pcl)}
                                  className="px-2.5 py-1 bg-red-50 text-red-700 text-xs font-semibold rounded"
                                >
                                  দাবি করুন
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">কুরিয়ার দাবি ও ঘাটতি তালিকা (Courier Claims)</h3>
              </div>
              {claims.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  এখনো কোনো কুরিয়ার দাবি তৈরি করা হয়নি
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-500">
                      <tr>
                        <th className="py-3 px-4">দাবি নম্বর</th>
                        <th className="py-3 px-4">কারণ ও কুরিয়ার</th>
                        <th className="py-3 px-4">ট্র্যাকিং</th>
                        <th className="py-3 px-4">দাবিকৃত টাকা</th>
                        <th className="py-3 px-4">দায়িত্বপ্রাপ্ত</th>
                        <th className="py-3 px-4 text-right">স্ট্যাটাস</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {claims.map((cl) => (
                        <tr key={cl.id}>
                          <td className="py-3 px-4 font-mono-num font-bold text-[#07865F]">{cl.claimNumber}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold">{cl.claimType}</p>
                            <p className="text-slate-400">{cl.courier}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-num">{cl.trackingCode || '-'}</td>
                          <td className="py-3 px-4 font-mono-num font-bold">{formatBDT(cl.amount)}</td>
                          <td className="py-3 px-4">{cl.assignee || '-'}</td>
                          <td className="py-3 px-4 text-right">
                            <select
                              value={cl.status}
                              onChange={async (e) => {
                                if (!activeStore) return;
                                await updateDoc(doc(db, 'stores', activeStore.id, 'courier_claims', cl.id), {
                                  status: e.target.value,
                                  updatedAt: serverTimestamp(),
                                });
                                showToast('দাবির অবস্থা আপডেট হয়েছে।', 'success');
                              }}
                              className="px-2 py-1 border border-[#E5E7EB] rounded bg-white text-xs font-semibold"
                            >
                              <option value="open">খোলা (Open)</option>
                              <option value="submitted">সাবমিট করা</option>
                              <option value="settled">নিষ্পত্তি (Settled)</option>
                              <option value="rejected">বাতিল</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Parcels Slide-over Filter Drawer */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-sm h-full p-5 overflow-y-auto shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">পার্সেল ফিল্টার</h3>
              <button type="button" onClick={() => setFilterDrawerOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">কুরিয়ার</label>
              <select
                value={filterCourier}
                onChange={(e) => setFilterCourier(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব কুরিয়ার</option>
                {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">ডেলিভারি অবস্থা</label>
              <select
                value={filterParcelStatus}
                onChange={(e) => setFilterParcelStatus(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব অবস্থা</option>
                {['Booked', 'Pickup Pending', 'In Transit', 'Delivered', 'Issue', 'Returned', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">টাকা মেলানো</label>
              <select
                value={filterReconStatus}
                onChange={(e) => setFilterReconStatus(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব</option>
                <option value="pending">অপেক্ষমাণ</option>
                <option value="matched">মিলেছে</option>
                <option value="short">কম এসেছে</option>
                <option value="claimed">দাবি করা</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">শুরুর তারিখ</label>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">শেষ তারিখ</label>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setFilterCourier('all');
                  setFilterParcelStatus('all');
                  setFilterReconStatus('all');
                  setFilterDateFrom('');
                  setFilterDateTo('');
                }}
                className="px-3 py-2 text-slate-600 font-semibold"
              >
                সব রিসেট করুন
              </button>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Returns Slide-over Filter Drawer */}
      {returnFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-sm h-full p-5 overflow-y-auto shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">রিটার্ন ফিল্টার</h3>
              <button type="button" onClick={() => setReturnFilterOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold mb-1">কুরিয়ার</label>
              <select
                value={returnFilterCourier}
                onChange={(e) => setReturnFilterCourier(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব কুরিয়ার</option>
                {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">ধরন</label>
              <select
                value={returnFilterType}
                onChange={(e) => setReturnFilterType(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব ধরন</option>
                <option value="ফেরত আসছে">ফেরত আসছে</option>
                <option value="বুঝে নেওয়া হয়েছে">বুঝে নেওয়া হয়েছে</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">কারণ</label>
              <select
                value={returnFilterReason}
                onChange={(e) => setReturnFilterReason(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="all">সব কারণ</option>
                {RETURN_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => {
                  setReturnFilterCourier('all');
                  setReturnFilterType('all');
                  setReturnFilterReason('all');
                }}
                className="px-3 py-2 text-slate-600 font-semibold"
              >
                রিসেট
              </button>
              <button
                type="button"
                onClick={() => setReturnFilterOpen(false)}
                className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Rider Trip Modal */}
      {tripModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 border border-[#E5E7EB] space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-[#E5E7EB]">
              <h3 className="font-bold text-sm">নতুন রাইডার ডেলিভারি ট্রিপ</h3>
              <button type="button" onClick={() => setTripModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateRiderTrip} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">রাইডারের নাম *</label>
                <input
                  required
                  value={newTripRider}
                  onChange={(e) => setNewTripRider(e.target.value)}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">রাইডারের মোবাইল</label>
                <input
                  value={newTripPhone}
                  onChange={(e) => setNewTripPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">পার্সেল সংখ্যা</label>
                  <input
                    type="number"
                    min="1"
                    value={newTripParcels}
                    onChange={(e) => setNewTripParcels(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">আদায়যোগ্য মোট COD (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={newTripExpected}
                    onChange={(e) => setNewTripExpected(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTripModalOpen(false)} className="px-3 py-2 bg-slate-100 rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  ট্রিপ শুরু করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Courier Claim Modal */}
      {claimModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 border border-[#E5E7EB] space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-[#E5E7EB]">
              <h3 className="font-bold text-sm">নতুন কুরিয়ার দাবি (Claim)</h3>
              <button type="button" onClick={() => setClaimModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateClaim} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">দাবির কারণ *</label>
                <select
                  value={claimType}
                  onChange={(e) => setClaimType(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  {CLAIM_TYPES.map((ct) => (
                    <option key={ct} value={ct}>{ct}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">কুরিয়ার</label>
                  <select
                    value={claimCourier}
                    onChange={(e) => setClaimCourier(e.target.value as CourierName)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    {['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">দাবিকৃত টাকা (৳) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={claimAmount}
                    onChange={(e) => setClaimAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">ট্র্যাকিং কোড</label>
                  <input
                    value={claimTracking}
                    onChange={(e) => setClaimTracking(e.target.value)}
                    placeholder="SF-XXXX"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">দায়িত্বপ্রাপ্ত ব্যক্তি</label>
                  <select
                    value={claimAssignee}
                    onChange={(e) => setClaimAssignee(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">বিস্তারিত নোট</label>
                <textarea
                  rows={2}
                  value={claimNote}
                  onChange={(e) => setClaimNote(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setClaimModalOpen(false)} className="px-3 py-2 bg-slate-100 rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  দাবি তৈরি করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Courier Label Print Modal */}
      {labelParcel && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 border border-[#E5E7EB] space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-[#E5E7EB] no-print">
              <h3 className="font-bold text-sm">কুরিয়ার লেবেল</h3>
              <button type="button" onClick={() => setLabelParcel(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="border-2 border-dashed border-slate-300 p-4 rounded-lg space-y-2 text-xs">
              <div className="flex justify-between font-bold text-sm">
                <span>{labelParcel.courier}</span>
                <span className="font-mono-num">{labelParcel.orderNumber}</span>
              </div>
              <p className="font-mono-num text-center py-2 bg-slate-100 rounded font-bold tracking-widest">
                ||| {labelParcel.trackingCode} |||
              </p>
              <p><strong>প্রাপক:</strong> {labelParcel.recipientName}</p>
              <p className="font-mono-num"><strong>মোবাইল:</strong> {labelParcel.recipientPhone}</p>
              <p className="text-sm font-bold pt-2 border-t border-slate-200 flex justify-between">
                <span>COD পরিমাণ:</span>
                <span className="font-mono-num">{formatBDT(labelParcel.expectedCod)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 bg-[#07865F] text-white text-xs font-bold rounded-lg no-print"
            >
              লেবেল প্রিন্ট করুন
            </button>
          </div>
        </div>
      )}

      {/* Reconcile Modal */}
      {reconcileParcel && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 border border-[#E5E7EB] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">COD টাকা মেলানো · {reconcileParcel.orderNumber}</h3>
              <button type="button" onClick={() => setReconcileParcel(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-500">
              পাওয়ার কথা (Expected COD): <strong className="font-mono-num">{formatBDT(reconcileParcel.expectedCod)}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">কুরিয়ার থেকে পাওয়া টাকা (৳)</label>
              <input
                type="number"
                min={0}
                value={receivedInput}
                onChange={(e) => setReceivedInput(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReconcileParcel(null)} className="px-3 py-2 text-xs bg-slate-100 rounded-lg">
                বাতিল
              </button>
              <button type="button" onClick={handleSaveReconciliation} className="px-4 py-2 text-xs bg-[#07865F] text-white font-semibold rounded-lg">
                সেভ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
