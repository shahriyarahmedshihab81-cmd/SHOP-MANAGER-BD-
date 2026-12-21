import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Package,
  Plus,
  Search,
  Edit3,
  Trash2,
  ArrowUpDown,
  AlertTriangle,
  Tags,
  Truck,
  X,
  History,
  Filter,
  Columns3,
  MoreVertical,
  Check,
  ChevronRight,
  ChevronLeft,
  Image as ImageIcon,
  Upload,
  Camera,
  Link2,
  Loader2,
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
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { Product, InventoryTransaction, ProductVariation } from '../../types';
import { createSafeId, formatBDT, formatDateBD } from '../../lib/formatters';
import { compressImageFile } from '../../lib/imageUtils';

interface CategoryItem {
  id: string;
  storeId: string;
  name: string;
  parentId?: string;
  sortOrder?: number;
  active?: boolean;
}

interface SupplierItem {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  company?: string;
  address?: string;
}

interface BrandItem {
  id: string;
  storeId: string;
  name: string;
  active?: boolean;
}

interface UnitItem {
  id: string;
  storeId: string;
  name: string;
  shortCode: string;
  allowFraction?: boolean;
}

type ProductTab =
  | 'all'
  | 'in_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'categories'
  | 'brands'
  | 'units'
  | 'suppliers'
  | 'logs';

const DEFAULT_UNITS: Array<{ name: string; shortCode: string; allowFraction: boolean }> = [
  { name: 'পিস', shortCode: 'পিস', allowFraction: false },
  { name: 'জোড়া', shortCode: 'জোড়া', allowFraction: false },
  { name: 'প্যাকেট', shortCode: 'প্যাকেট', allowFraction: false },
  { name: 'কেজি', shortCode: 'কেজি', allowFraction: true },
  { name: 'লিটার', shortCode: 'লিটার', allowFraction: true },
  { name: 'গজ', shortCode: 'গজ', allowFraction: true },
];

export const ProductsInventoryPage: React.FC = () => {
  const { activeStore, currentMember } = useAuth();
  const { products, inventoryLogs, addProduct, updateProduct, deleteProduct, adjustProductStock } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewFinancials = currentMember?.canViewFinancials ?? true;
  const canManageInventory = currentMember?.canManageInventory ?? true;

  const [tab, setTab] = useState<ProductTab>('all');
  const [search, setSearch] = useState('');

  // Filter Drawer & Columns
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [brandFilter, setBrandFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    sku: true,
    category: true,
    brand: true,
    purchase: true,
    selling: true,
    stock: true,
  });

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);

  // 4-Step Product Wizard Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [editing, setEditing] = useState<Product | null>(null);

  // Step 1
  const [pType, setPType] = useState<'standard' | 'combo' | 'raw_material' | 'service'>('standard');
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('সাধারণ');
  const [pImage, setPImage] = useState('');
  const [comboItems, setComboItems] = useState<Array<{ productId: string; name: string; quantity: number }>>([]);
  // Step 2
  const [pSelling, setPSelling] = useState('950');
  const [pPurchase, setPPurchase] = useState('500');
  const [pStock, setPStock] = useState('20');
  const [pUnit, setPUnit] = useState('পিস');
  const [pLowAlert, setPLowAlert] = useState('5');
  const [pWeightKg, setPWeightKg] = useState('0.5');
  // Step 3 (Variations)
  const [hasVariations, setHasVariations] = useState(false);
  const [varAttrs, setVarAttrs] = useState<Array<{ name: string; valuesText: string }>>([
    { name: 'সাইজ', valuesText: 'M, L, XL' },
  ]);
  const [variations, setVariations] = useState<ProductVariation[]>([]);
  const [bulkVarPrice, setBulkVarPrice] = useState('');
  const [bulkVarStock, setBulkVarStock] = useState('');
  // Step 4
  const [pDesc, setPDesc] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [saving, setSaving] = useState(false);

  // Image Upload State (PC / Phone Gallery / Camera / URL)
  const [imageUploading, setImageUploading] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Inline Quick Modals inside Wizard
  const [quickCatModal, setQuickCatModal] = useState(false);
  const [quickBrandModal, setQuickBrandModal] = useState(false);

  // Category / Brand / Unit Modals & Tabs
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatParent, setNewCatParent] = useState('');
  const [newCatOrder, setNewCatOrder] = useState('1');
  const [catMenuId, setCatMenuId] = useState<string | null>(null);

  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [brandSearch, setBrandSearch] = useState('');
  const [brandStatusTab, setBrandStatusTab] = useState<'all' | 'active' | 'inactive'>('all');
  const [newBrandName, setNewBrandName] = useState('');
  const [brandMenuId, setBrandMenuId] = useState<string | null>(null);

  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitShort, setNewUnitShort] = useState('');
  const [newUnitFraction, setNewUnitFraction] = useState(false);

  // Stock Adjustment Modal
  const [stockModalProduct, setStockModalProduct] = useState<Product | null>(null);
  const [stockType, setStockType] = useState<InventoryTransaction['type']>('stock_in');
  const [stockQtyDelta, setStockQtyDelta] = useState('10');
  const [stockNote, setStockNote] = useState('');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCompany, setSupCompany] = useState('');
  const [supAddress, setSupAddress] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (
      t &&
      ['all', 'in_stock', 'low_stock', 'out_of_stock', 'categories', 'brands', 'units', 'suppliers', 'logs'].includes(t)
    ) {
      setTab(t as ProductTab);
    }
    const editId = searchParams.get('edit');
    if (editId && products.length > 0) {
      const target = products.find((p) => p.id === editId);
      if (target) {
        openEditModal(target);
        searchParams.delete('edit');
        setSearchParams(searchParams, { replace: true });
      }
    }
    if (searchParams.get('action') === 'add') {
      openAddModal();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, products.length]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'categories'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setCategories(snap.docs.map((d) => d.data() as CategoryItem)),
      (err) => handleFirestoreError(err, OperationType.LIST, `stores/${activeStore.id}/categories`)
    );
    const u2 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'suppliers'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setSuppliers(snap.docs.map((d) => d.data() as SupplierItem)),
      (err) => handleFirestoreError(err, OperationType.LIST, `stores/${activeStore.id}/suppliers`)
    );
    const u3 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'brands'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setBrands(snap.docs.map((d) => d.data() as BrandItem)),
      () => {}
    );
    const u4 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'units'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setUnits(snap.docs.map((d) => d.data() as UnitItem)),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [activeStore?.id]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(['সাধারণ', 'পাঞ্জাবি', 'শাড়ি', 'থ্রি-পিস', 'ব্যাগ ও জুতা', 'ইলেকট্রনিক্স']);
    categories.forEach((c) => set.add(c.name));
    products.forEach((p) => p.category && set.add(p.category));
    return Array.from(set);
  }, [categories, products]);

  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    brands.forEach((b) => set.add(b.name));
    products.forEach((p) => p.brand && set.add(p.brand));
    return Array.from(set);
  }, [brands, products]);

  const mergedUnits = useMemo(() => {
    const existingNames = new Set(units.map((u) => u.name));
    const defaultsAsItems: UnitItem[] = DEFAULT_UNITS.filter((d) => !existingNames.has(d.name)).map((d) => ({
      id: `default_${d.name}`,
      storeId: activeStore?.id || '',
      name: d.name,
      shortCode: d.shortCode,
      allowFraction: d.allowFraction,
    }));
    return [...units, ...defaultsAsItems];
  }, [units, activeStore?.id]);

  const counts = useMemo(() => {
    const inStock = products.filter((p) => p.stockQty > (p.lowStockAlert || 5)).length;
    const lowStock = products.filter((p) => p.stockQty > 0 && p.stockQty <= (p.lowStockAlert || 5)).length;
    const outOfStock = products.filter((p) => p.stockQty <= 0).length;
    const totalValuation = products.reduce((s, p) => s + p.purchasePrice * p.stockQty, 0);
    return { inStock, lowStock, outOfStock, totalValuation };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (tab === 'in_stock' && p.stockQty <= (p.lowStockAlert || 5)) return false;
      if (tab === 'low_stock' && (p.stockQty <= 0 || p.stockQty > (p.lowStockAlert || 5))) return false;
      if (tab === 'out_of_stock' && p.stockQty > 0) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (brandFilter !== 'All' && (p.brand || '') !== brandFilter) return false;
      if (typeFilter !== 'All' && (p.productType || 'standard') !== typeFilter) return false;
      if (statusFilter !== 'All' && (p.status || 'active') !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [products, tab, categoryFilter, brandFilter, typeFilter, statusFilter, search]);

  // Regenerate combinations when attribute inputs change
  const regenerateVariations = (attrs: Array<{ name: string; valuesText: string }>) => {
    const lists = attrs
      .map((a) => a.valuesText.split(',').map((s) => s.trim()).filter(Boolean))
      .filter((arr) => arr.length > 0);
    if (lists.length === 0) {
      setVariations([]);
      return;
    }
    const combos = lists.reduce<string[][]>(
      (acc, curr) => acc.flatMap((prev) => curr.map((val) => [...prev, val])),
      [[]]
    );
    const defaultPrice = Number(pSelling) || 0;
    const defaultStock = Math.max(0, Math.round(Number(pStock) / Math.max(1, combos.length)) || 5);
    setVariations(
      combos.slice(0, 40).map((parts, idx) => ({
        id: `var_${idx}`,
        label: parts.join(' / '),
        sku: `${pSku || 'SKU'}-${idx + 1}`,
        sellingPrice: defaultPrice,
        stockQty: defaultStock,
      }))
    );
  };

  function openAddModal() {
    setEditing(null);
    setWizardStep(1);
    setPType('standard');
    setPName('');
    setPCategory(categoryOptions[0] || 'সাধারণ');
    setPImage('');
    setComboItems([]);
    setPSelling('950');
    setPPurchase('500');
    setPStock('20');
    setPUnit('পিস');
    setPLowAlert('5');
    setPWeightKg('0.5');
    setHasVariations(false);
    setVarAttrs([{ name: 'সাইজ', valuesText: 'M, L, XL' }]);
    setVariations([]);
    setPDesc('');
    setPBrand('');
    setPSku(`SKU-${Math.floor(1000 + Math.random() * 9000)}`);
    setPBarcode('');
    setShowUrlInput(false);
    setModalOpen(true);
  }

  function openEditModal(prod: Product) {
    setEditing(prod);
    setWizardStep(1);
    setPType(prod.productType || 'standard');
    setPName(prod.name);
    setPCategory(prod.category);
    setPImage(prod.imageUrl || '');
    setShowUrlInput(Boolean(prod.imageUrl && !prod.imageUrl.startsWith('data:')));
    setComboItems(prod.comboItems || []);
    setPSelling(String(prod.sellingPrice));
    setPPurchase(String(prod.purchasePrice));
    setPStock(String(prod.stockQty));
    setPUnit(prod.unit || 'পিস');
    setPLowAlert(String(prod.lowStockAlert ?? 5));
    setPWeightKg(String(((prod.weightGrams || 500) / 1000).toFixed(2)));
    setHasVariations(Boolean(prod.hasVariations && prod.variations && prod.variations.length > 0));
    setVariations(prod.variations || []);
    setPDesc(prod.description || '');
    setPBrand(prod.brand || '');
    setPSku(prod.sku);
    setPBarcode(prod.barcode || '');
    setModalOpen(true);
  }

  const handleProductImageFile = async (file?: File | null) => {
    if (!file) return;
    setImageUploading(true);
    try {
      const compressed = await compressImageFile(file, 800, 180000);
      setPImage(compressed);
      setShowUrlInput(false);
      showToast('ছবি সফলভাবে যুক্ত হয়েছে।', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।', 'error');
    } finally {
      setImageUploading(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      showToast('প্রোডাক্টের নাম দিন।', 'error');
      setWizardStep(1);
      return;
    }
    setSaving(true);
    try {
      const totalVarStock =
        hasVariations && variations.length > 0
          ? variations.reduce((s, v) => s + (Number(v.stockQty) || 0), 0)
          : Math.max(0, Math.round(Number(pStock) || 0));

      const payload: Omit<Product, 'id' | 'storeId' | 'createdAt' | 'updatedAt'> = {
        name: pName.trim(),
        sku: pSku.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: pBarcode.trim(),
        category: pCategory.trim() || 'সাধারণ',
        brand: pBrand.trim(),
        unit: pUnit || 'পিস',
        productType: pType,
        status: editing?.status || 'active',
        purchasePrice: canViewFinancials ? Math.max(0, Number(pPurchase) || 0) : editing?.purchasePrice || 0,
        sellingPrice: Math.max(0, Number(pSelling) || 0),
        stockQty: totalVarStock,
        lowStockAlert: Math.max(0, Math.round(Number(pLowAlert) || 5)),
        weightGrams: Math.round((Number(pWeightKg) || 0.5) * 1000),
        imageUrl: pImage.trim(),
        description: pDesc.trim(),
        hasVariations,
        variations: hasVariations ? variations : [],
        comboItems: pType === 'combo' ? comboItems : [],
      };
      if (editing) {
        await updateProduct(editing.id, payload);
        showToast('প্রোডাক্ট আপডেট হয়েছে।', 'success');
      } else {
        await addProduct(payload);
        showToast('নতুন প্রোডাক্ট যুক্ত হয়েছে।', 'success');
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    const ok = await confirmAction({
      title: 'প্রোডাক্ট ডিলিট করবেন?',
      message: `"${prod.name}" তালিকা থেকে মুছে ফেলা হবে।`,
      confirmLabel: 'ডিলিট করুন',
      danger: true,
    });
    if (!ok) return;
    await deleteProduct(prod.id);
    showToast('প্রোডাক্ট মুছে ফেলা হয়েছে।', 'info');
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalProduct) return;
    const qty = Math.round(Number(stockQtyDelta) || 0);
    if (qty <= 0) {
      showToast('সঠিক পরিমাণ দিন।', 'error');
      return;
    }
    const delta = stockType === 'stock_out' ? -qty : qty;
    await adjustProductStock(
      stockModalProduct,
      delta,
      stockType,
      stockNote.trim() || (stockType === 'stock_in' ? 'নতুন স্টক ক্রয়' : stockType === 'stock_out' ? 'স্টক আউট' : 'স্টক সমন্বয়')
    );
    setStockModalProduct(null);
    setStockNote('');
    showToast('স্টক আপডেট হয়েছে।', 'success');
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !newCatName.trim()) return;
    const id = createSafeId('cat');
    await setDoc(doc(db, 'stores', activeStore.id, 'categories', id), {
      id,
      storeId: activeStore.id,
      name: newCatName.trim(),
      parentId: newCatParent || '',
      sortOrder: Number(newCatOrder) || 1,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setPCategory(newCatName.trim());
    setNewCatName('');
    setCatModalOpen(false);
    setQuickCatModal(false);
    showToast('ক্যাটাগরি যোগ হয়েছে।', 'success');
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !newBrandName.trim()) return;
    const id = createSafeId('brd');
    await setDoc(doc(db, 'stores', activeStore.id, 'brands', id), {
      id,
      storeId: activeStore.id,
      name: newBrandName.trim(),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setPBrand(newBrandName.trim());
    setNewBrandName('');
    setBrandModalOpen(false);
    setQuickBrandModal(false);
    showToast('ব্র্যান্ড যোগ হয়েছে।', 'success');
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !newUnitName.trim()) return;
    const id = createSafeId('unt');
    await setDoc(doc(db, 'stores', activeStore.id, 'units', id), {
      id,
      storeId: activeStore.id,
      name: newUnitName.trim(),
      shortCode: newUnitShort.trim() || newUnitName.trim(),
      allowFraction: newUnitFraction,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewUnitName('');
    setNewUnitShort('');
    setNewUnitFraction(false);
    setUnitModalOpen(false);
    showToast('ইউনিট যোগ হয়েছে।', 'success');
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !supName.trim() || !supPhone.trim()) {
      showToast('সাপ্লায়ারের নাম ও মোবাইল নম্বর দিন।', 'error');
      return;
    }
    const id = createSafeId('sup');
    await setDoc(doc(db, 'stores', activeStore.id, 'suppliers', id), {
      id,
      storeId: activeStore.id,
      name: supName.trim(),
      phone: supPhone.trim(),
      company: supCompany.trim(),
      address: supAddress.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setSupName('');
    setSupPhone('');
    setSupCompany('');
    setSupAddress('');
    showToast('সাপ্লায়ার যুক্ত হয়েছে।', 'success');
  };

  const filteredBrands = useMemo(() => {
    return brands.filter((b) => {
      const isAct = b.active !== false;
      if (brandStatusTab === 'active' && !isAct) return false;
      if (brandStatusTab === 'inactive' && isAct) return false;
      if (brandSearch.trim() && !b.name.toLowerCase().includes(brandSearch.toLowerCase())) return false;
      return true;
    });
  }, [brands, brandSearch, brandStatusTab]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">প্রোডাক্ট ও ইনভেন্টরি ম্যানেজমেন্ট</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            স্টক লেভেল, ভ্যারিয়েশন, কম্বো প্যাক, ক্যাটাগরি, ব্র্যান্ড ও ইউনিট পরিচালনা করুন
          </p>
        </div>
        {canManageInventory && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> নতুন প্রোডাক্ট
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">মোট প্রোডাক্ট</p>
          <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">{products.length}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">পর্যাপ্ত স্টক</p>
          <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">{counts.inStock}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">স্টক কম / শেষ</p>
          <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">
            {counts.lowStock + counts.outOfStock}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs text-slate-500">মোট স্টক মূল্য (ক্রয়)</p>
          <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">
            {canViewFinancials ? formatBDT(counts.totalValuation) : 'গোপন'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-2">
        {(
          [
            ['all', `সব প্রোডাক্ট (${products.length})`],
            ['in_stock', `স্টক আছে (${counts.inStock})`],
            ['low_stock', `কিনতে হবে (${counts.lowStock})`],
            ['out_of_stock', `স্টক শেষ (${counts.outOfStock})`],
            ['categories', `ক্যাটাগরি (${categories.length})`],
            ['brands', `ব্র্যান্ড (${brands.length})`],
            ['units', `ইউনিট (${mergedUnits.length})`],
            ['suppliers', `সাপ্লায়ার (${suppliers.length})`],
            ['logs', `স্টক হিস্ট্রি (${inventoryLogs.length})`],
          ] as [ProductTab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === k
                ? 'bg-[#07865F] text-white'
                : 'bg-white border border-[#E5E7EB] text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Product Table Tabs */}
      {['all', 'in_stock', 'low_stock', 'out_of_stock'].includes(tab) && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2.5 items-center justify-between bg-white border border-[#E5E7EB] rounded-xl p-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="প্রোডাক্টের নাম, SKU, ব্র্যান্ড বা বারকোড দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#07865F]"
              />
            </div>
            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(true)}
                className="px-3 py-2 text-xs font-semibold border border-[#E5E7EB] hover:border-[#07865F] rounded-lg bg-white inline-flex items-center gap-1.5"
              >
                <Filter className="w-3.5 h-3.5 text-[#07865F]" /> ফিল্টার
              </button>
              <button
                type="button"
                onClick={() => setColumnsOpen(!columnsOpen)}
                className="px-3 py-2 text-xs font-semibold border border-[#E5E7EB] hover:border-[#07865F] rounded-lg bg-white inline-flex items-center gap-1.5"
              >
                <Columns3 className="w-3.5 h-3.5 text-slate-500" /> কলাম
              </button>
              {columnsOpen && (
                <div className="absolute right-0 top-11 w-48 bg-white border border-[#E5E7EB] rounded-xl shadow-xl p-2 z-20 text-xs space-y-1">
                  {(
                    [
                      ['sku', 'SKU কোড'],
                      ['category', 'ক্যাটাগরি'],
                      ['brand', 'ব্র্যান্ড'],
                      ['purchase', 'ক্রয়মূল্য'],
                      ['selling', 'বিক্রয়মূল্য'],
                      ['stock', 'স্টক'],
                    ] as const
                  ).map(([colKey, colLabel]) => (
                    <label key={colKey} className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visibleCols[colKey]}
                        onChange={(e) => setVisibleCols({ ...visibleCols, [colKey]: e.target.checked })}
                        className="accent-[#07865F]"
                      />
                      <span>{colLabel}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">প্রোডাক্ট</th>
                    {visibleCols.sku && <th className="py-3 px-3 font-semibold">SKU / ভ্যারিয়েশন</th>}
                    {visibleCols.category && <th className="py-3 px-3 font-semibold">ক্যাটাগরি</th>}
                    {visibleCols.brand && <th className="py-3 px-3 font-semibold">ব্র্যান্ড</th>}
                    {canViewFinancials && visibleCols.purchase && <th className="py-3 px-3 font-semibold">ক্রয়মূল্য</th>}
                    {visibleCols.selling && <th className="py-3 px-3 font-semibold">বিক্রয়মূল্য</th>}
                    {visibleCols.stock && <th className="py-3 px-3 font-semibold">স্টক</th>}
                    <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        কোনো প্রোডাক্ট পাওয়া যায়নি
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const isOut = p.stockQty <= 0;
                      const isLow = !isOut && p.stockQty <= (p.lowStockAlert || 5);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <Link to={`/dashboard/products/${p.id}`} className="flex items-center gap-3 group">
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#07865F] flex items-center justify-center font-bold shrink-0">
                                  {p.name.charAt(0)}
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-[#172033] group-hover:text-[#07865F]">
                                  {p.name}
                                </p>
                                <span className="text-[10px] text-slate-400">
                                  {p.productType === 'combo' ? 'কম্বো প্যাক' : p.isDemo ? 'ডেমো প্রোডাক্ট' : 'বিস্তারিত দেখুন →'}
                                </span>
                              </div>
                            </Link>
                          </td>
                          {visibleCols.sku && (
                            <td className="py-3 px-3">
                              <p className="font-mono-num font-medium text-slate-700">{p.sku}</p>
                              {p.hasVariations && p.variations && p.variations.length > 0 && (
                                <p className="text-[11px] text-[#07865F]">{p.variations.length}টি ভ্যারিয়েশন</p>
                              )}
                            </td>
                          )}
                          {visibleCols.category && <td className="py-3 px-3 text-slate-600">{p.category}</td>}
                          {visibleCols.brand && <td className="py-3 px-3 text-slate-600">{p.brand || '—'}</td>}
                          {canViewFinancials && visibleCols.purchase && (
                            <td className="py-3 px-3 font-mono-num text-slate-600">{formatBDT(p.purchasePrice)}</td>
                          )}
                          {visibleCols.selling && (
                            <td className="py-3 px-3 font-mono-num font-bold text-[#07865F]">
                              {formatBDT(p.sellingPrice)}
                            </td>
                          )}
                          {visibleCols.stock && (
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono-num font-semibold ${
                                  isOut
                                    ? 'bg-red-50 text-red-700'
                                    : isLow
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-emerald-50 text-[#07865F]'
                                }`}
                              >
                                {(isOut || isLow) && <AlertTriangle className="w-3 h-3" />}
                                {p.stockQty} {p.unit || 'পিস'}
                              </span>
                            </td>
                          )}
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canManageInventory && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStockModalProduct(p);
                                      setStockType('stock_in');
                                      setStockQtyDelta('10');
                                    }}
                                    className="px-2 py-1 border border-[#E5E7EB] hover:border-[#07865F] rounded text-[11px] font-medium inline-flex items-center gap-1"
                                  >
                                    <ArrowUpDown className="w-3 h-3" /> স্টক
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(p)}
                                    className="p-1.5 text-slate-500 hover:text-[#07865F] rounded hover:bg-slate-100"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProduct(p)}
                                    className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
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

      {/* Categories Tab */}
      {tab === 'categories' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Tags className="w-4 h-4 text-[#07865F]" /> প্রোডাক্টের ক্যাটাগরি
              </h3>
              <p className="text-xs text-slate-500">সাব-ক্যাটাগরি ও ক্রম অনুযায়ী ক্যাটাগরি সাজান</p>
            </div>
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> নতুন ক্যাটাগরি
            </button>
          </div>
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">ক্যাটাগরির নাম</th>
                  <th className="py-3 px-3 font-semibold">মূল ক্যাটাগরি</th>
                  <th className="py-3 px-3 font-semibold">প্রোডাক্ট সংখ্যা</th>
                  <th className="py-3 px-3 font-semibold">স্ট্যাটাস</th>
                  <th className="py-3 px-4 text-right font-semibold">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      এখনো কোনো ক্যাটাগরি তৈরি হয়নি
                    </td>
                  </tr>
                ) : (
                  categories.map((c) => {
                    const count = products.filter((p) => p.category === c.name).length;
                    const parentName = categories.find((pc) => pc.id === c.parentId)?.name || '—';
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-[#172033]">{c.name}</td>
                        <td className="py-3 px-3 text-slate-500">{parentName}</td>
                        <td className="py-3 px-3 font-mono-num">{count}টি</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              c.active !== false ? 'bg-emerald-50 text-[#07865F]' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {c.active !== false ? 'অ্যাক্টিভ' : 'ইনঅ্যাক্টিভ'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right relative">
                          <button
                            type="button"
                            onClick={() => setCatMenuId(catMenuId === c.id ? null : c.id)}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          {catMenuId === c.id && (
                            <div className="absolute right-4 top-9 w-40 bg-white border border-[#E5E7EB] rounded-lg shadow-lg p-1 z-20 text-left">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!activeStore) return;
                                  await updateDoc(doc(db, 'stores', activeStore.id, 'categories', c.id), {
                                    active: c.active === false,
                                    updatedAt: serverTimestamp(),
                                  });
                                  setCatMenuId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-50"
                              >
                                {c.active !== false ? 'ইনঅ্যাক্টিভ করুন' : 'অ্যাক্টিভ করুন'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!activeStore) return;
                                  await deleteDoc(doc(db, 'stores', activeStore.id, 'categories', c.id));
                                  setCatMenuId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-red-50 text-red-600"
                              >
                                ডিলিট করুন
                              </button>
                            </div>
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
      )}

      {/* Brands Tab */}
      {tab === 'brands' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['all', 'active', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setBrandStatusTab(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    brandStatusTab === st
                      ? 'bg-[#07865F] text-white'
                      : 'border border-[#E5E7EB] text-slate-600'
                  }`}
                >
                  {st === 'all' ? 'সব' : st === 'active' ? 'অ্যাক্টিভ' : 'ইনঅ্যাক্টিভ'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                placeholder="ব্র্যান্ড খুঁজুন..."
                className="px-3 py-2 border border-[#E5E7EB] rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={() => setBrandModalOpen(true)}
                className="px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> নতুন ব্র্যান্ড
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">ব্র্যান্ডের নাম</th>
                  <th className="py-3 px-3 font-semibold">প্রোডাক্ট সংখ্যা</th>
                  <th className="py-3 px-3 font-semibold">স্ট্যাটাস</th>
                  <th className="py-3 px-4 text-right font-semibold">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredBrands.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      কোনো ব্র্যান্ড পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredBrands.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold">{b.name}</td>
                      <td className="py-3 px-3 font-mono-num">
                        {products.filter((p) => p.brand === b.name).length}টি
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            b.active !== false ? 'bg-emerald-50 text-[#07865F]' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {b.active !== false ? 'অ্যাক্টিভ' : 'ইনঅ্যাক্টিভ'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right relative">
                        <button
                          type="button"
                          onClick={() => setBrandMenuId(brandMenuId === b.id ? null : b.id)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {brandMenuId === b.id && (
                          <div className="absolute right-4 top-9 w-40 bg-white border border-[#E5E7EB] rounded-lg shadow-lg p-1 z-20 text-left">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!activeStore) return;
                                await updateDoc(doc(db, 'stores', activeStore.id, 'brands', b.id), {
                                  active: b.active === false,
                                  updatedAt: serverTimestamp(),
                                });
                                setBrandMenuId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-50"
                            >
                              {b.active !== false ? 'ইনঅ্যাক্টিভ করুন' : 'অ্যাক্টিভ করুন'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!activeStore) return;
                                await deleteDoc(doc(db, 'stores', activeStore.id, 'brands', b.id));
                                setBrandMenuId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded hover:bg-red-50 text-red-600"
                            >
                              ডিলিট করুন
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Units Tab */}
      {tab === 'units' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">পরিমাপের ইউনিট</h3>
              <p className="text-xs text-slate-500">পিস, জোড়া, প্যাকেট, কেজি, লিটার, গজ বা নতুন ইউনিট</p>
            </div>
            <button
              type="button"
              onClick={() => setUnitModalOpen(true)}
              className="px-3.5 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> নতুন ইউনিট
            </button>
          </div>
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">ইউনিটের নাম</th>
                  <th className="py-3 px-3 font-semibold">ছোট নাম</th>
                  <th className="py-3 px-3 font-semibold">ভগ্নাংশ চলবে</th>
                  <th className="py-3 px-4 text-right font-semibold">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {mergedUnits.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold">{u.name}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-600">{u.shortCode}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          u.allowFraction ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.allowFraction ? 'ভগ্নাংশ চলে' : 'শুধু পুরো সংখ্যা'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!u.id.startsWith('default_') ? (
                        <button
                          type="button"
                          onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'units', u.id))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">ডিফল্ট</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Suppliers Tab */}
      {tab === 'suppliers' && (
        <div className="grid md:grid-cols-2 gap-5">
          <form onSubmit={handleAddSupplier} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#07865F]" /> সাপ্লায়ার / পাইকার যোগ করুন
            </h3>
            <input
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="সাপ্লায়ারের নাম *"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
            <input
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              placeholder="মোবাইল নম্বর (01XXXXXXXXX) *"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
            <input
              value={supCompany}
              onChange={(e) => setSupCompany(e.target.value)}
              placeholder="প্রতিষ্ঠানের নাম (ঐচ্ছিক)"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
            <input
              value={supAddress}
              onChange={(e) => setSupAddress(e.target.value)}
              placeholder="ঠিকানা (যেমন: ইসলামপুর, ঢাকা)"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
            <button type="submit" className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg">
              সাপ্লায়ার সেভ করুন
            </button>
          </form>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <h3 className="text-sm font-bold mb-3">সাপ্লায়ার তালিকা</h3>
            <div className="divide-y divide-[#E5E7EB] text-xs">
              {suppliers.length === 0 ? (
                <p className="text-slate-400 py-6 text-center">কোনো সাপ্লায়ার যুক্ত করা হয়নি</p>
              ) : (
                suppliers.map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold">
                        {s.name} {s.company ? `(${s.company})` : ''}
                      </p>
                      <p className="text-slate-500 font-mono-num">
                        {s.phone} {s.address ? `· ${s.address}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'suppliers', s.id))}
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

      {/* Stock Logs Tab */}
      {tab === 'logs' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB] text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">তারিখ</th>
                  <th className="py-3 px-4 font-semibold">প্রোডাক্ট</th>
                  <th className="py-3 px-4 font-semibold">ধরন</th>
                  <th className="py-3 px-4 font-semibold">পরিবর্তন</th>
                  <th className="py-3 px-4 font-semibold">নোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {inventoryLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      <History className="w-7 h-7 mx-auto mb-1 opacity-40" />
                      কোনো স্টক মুভমেন্ট রেকর্ড নেই
                    </td>
                  </tr>
                ) : (
                  inventoryLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{formatDateBD(log.createdAt)}</td>
                      <td className="py-2.5 px-4 font-medium">{log.productName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{log.type}</td>
                      <td
                        className={`py-2.5 px-4 font-mono-num font-bold ${
                          log.quantityChange >= 0 ? 'text-[#07865F]' : 'text-red-600'
                        }`}
                      >
                        {log.quantityChange >= 0 ? `+${log.quantityChange}` : log.quantityChange}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{log.note || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Filter Drawer */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-sm bg-white h-full p-5 shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <h3 className="text-sm font-bold">প্রোডাক্ট ফিল্টার</h3>
                <button type="button" onClick={() => setFilterDrawerOpen(false)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div>
                <label className="block font-semibold mb-1">ক্যাটাগরি</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব ক্যাটাগরি</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">ব্র্যান্ড</label>
                <select
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব ব্র্যান্ড</option>
                  {brandOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">দোকান</label>
                <input
                  readOnly
                  value={activeStore?.name || ''}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">প্রোডাক্টের ধরন</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব ধরন</option>
                  <option value="standard">সাধারণ প্রোডাক্ট</option>
                  <option value="raw_material">কাঁচামাল</option>
                  <option value="combo">কম্বো প্যাক</option>
                  <option value="service">সার্ভিস</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">স্ট্যাটাস</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="All">সব</option>
                  <option value="active">অ্যাক্টিভ</option>
                  <option value="inactive">ইনঅ্যাক্টিভ</option>
                </select>
              </div>
            </div>
            <div className="pt-4 border-t border-[#E5E7EB] flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  setBrandFilter('All');
                  setTypeFilter('All');
                  setStatusFilter('All');
                }}
                className="flex-1 py-2 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                রিসেট
              </button>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="flex-1 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold"
              >
                প্রয়োগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4-Step Product Wizard Modal with Sticky Preview */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] max-w-4xl w-full shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Wizard Top Bar */}
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#172033]">
                  {editing ? 'প্রোডাক্ট এডিট করুন' : 'নতুন প্রোডাক্ট যোগ করুন'}
                </h3>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {(
                    [
                      [1, 'নাম ও ছবি'],
                      [2, 'দাম ও স্টক'],
                      [3, 'ভ্যারিয়েশন'],
                      [4, 'শেষ ধাপ'],
                    ] as const
                  ).map(([num, label]) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setWizardStep(num)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                        wizardStep === num
                          ? 'bg-[#07865F] text-white'
                          : wizardStep > num
                            ? 'bg-emerald-50 text-[#07865F]'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
                        {wizardStep > num ? <Check className="w-2.5 h-2.5" /> : num}
                      </span>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body: Left Step + Right Sticky Preview */}
            <form onSubmit={handleSaveProduct} className="flex-1 overflow-y-auto grid md:grid-cols-3">
              <div className="md:col-span-2 p-6 space-y-4 text-xs">
                {wizardStep === 1 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block font-semibold mb-1.5">প্রোডাক্টের ধরন</label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          ['standard', 'সাধারণ প্রোডাক্ট', 'একক প্রোডাক্ট বা সাইজ/রঙ'],
                          ['combo', 'কম্বো প্যাক', 'একাধিক প্রোডাক্ট মিলিয়ে বান্ডিল'],
                        ].map(([val, title, desc]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setPType(val as 'standard' | 'combo')}
                            className={`p-3 rounded-xl border text-left transition-colors ${
                              pType === val ? 'border-[#07865F] bg-emerald-50/40' : 'border-[#E5E7EB]'
                            }`}
                          >
                            <p className="font-bold text-[#172033]">{title}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">প্রোডাক্টের নাম *</label>
                      <input
                        required
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        placeholder="যেমন: প্রিমিয়াম কটন পাঞ্জাবি"
                        className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">ক্যাটাগরি</label>
                      <div className="flex gap-2">
                        <select
                          value={pCategory}
                          onChange={(e) => setPCategory(e.target.value)}
                          className="flex-1 px-3 py-2.5 border border-[#E5E7EB] rounded-lg bg-white"
                        >
                          {categoryOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setQuickCatModal(true)}
                          className="px-3 py-2 border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-[#07865F] font-bold"
                          title="দ্রুত নতুন ক্যাটাগরি"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {pType === 'combo' && (
                      <div className="p-3 bg-slate-50 border border-[#E5E7EB] rounded-xl space-y-2">
                        <p className="font-semibold">কম্বো প্যাকের প্রোডাক্ট বেছে নিন</p>
                        <select
                          onChange={(e) => {
                            const found = products.find((x) => x.id === e.target.value);
                            if (found && !comboItems.some((c) => c.productId === found.id)) {
                              setComboItems([...comboItems, { productId: found.id, name: found.name, quantity: 1 }]);
                            }
                          }}
                          className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                          defaultValue=""
                        >
                          <option value="" disabled>
                            + প্রোডাক্ট যোগ করুন
                          </option>
                          {products.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.name} ({formatBDT(pr.sellingPrice)})
                            </option>
                          ))}
                        </select>
                        {comboItems.map((ci) => (
                          <div key={ci.productId} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-[#E5E7EB]">
                            <span>{ci.name}</span>
                            <button
                              type="button"
                              onClick={() => setComboItems(comboItems.filter((x) => x.productId !== ci.productId))}
                              className="text-red-500 text-[11px]"
                            >
                              বাদ দিন
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="block font-semibold">প্রোডাক্টের ছবি</label>
                        <button
                          type="button"
                          onClick={() => setShowUrlInput((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#07865F] hover:underline"
                        >
                          <Link2 className="w-3 h-3" />
                          {showUrlInput ? 'লিংক বক্স লুকান' : 'অথবা ছবির লিংক (URL) দিন'}
                        </button>
                      </div>

                      <input
                        ref={galleryInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleProductImageFile(e.target.files?.[0])}
                        className="hidden"
                      />
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleProductImageFile(e.target.files?.[0])}
                        className="hidden"
                      />

                      {pImage ? (
                        <div className="p-3 border border-[#E5E7EB] rounded-xl bg-slate-50/70 flex items-center gap-3">
                          <img
                            src={pImage}
                            alt={pName || 'প্রোডাক্ট'}
                            className="w-16 h-16 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-[#172033] text-xs">
                              {pImage.startsWith('data:')
                                ? 'পিসি / গ্যালারি থেকে ছবি যুক্ত হয়েছে'
                                : 'ছবির লিংক যুক্ত হয়েছে'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {pImage.startsWith('data:') ? 'অটো-অপ্টিমাইজড ছবি' : pImage}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <button
                                type="button"
                                disabled={imageUploading}
                                onClick={() => galleryInputRef.current?.click()}
                                className="px-2.5 py-1 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-md text-[11px] font-semibold inline-flex items-center gap-1 text-[#172033]"
                              >
                                <Upload className="w-3 h-3 text-[#07865F]" /> ছবি বদলান
                              </button>
                              <button
                                type="button"
                                disabled={imageUploading}
                                onClick={() => cameraInputRef.current?.click()}
                                className="px-2.5 py-1 bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-md text-[11px] font-semibold inline-flex items-center gap-1 text-[#172033]"
                              >
                                <Camera className="w-3 h-3 text-[#07865F]" /> ক্যামেরা
                              </button>
                              <button
                                type="button"
                                onClick={() => setPImage('')}
                                className="px-2.5 py-1 bg-white border border-red-200 hover:bg-red-50 rounded-md text-[11px] font-semibold text-red-600 inline-flex items-center gap-1"
                              >
                                <X className="w-3 h-3" /> মুছুন
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingImage(true);
                          }}
                          onDragLeave={() => setIsDraggingImage(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingImage(false);
                            handleProductImageFile(e.dataTransfer.files?.[0]);
                          }}
                          className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                            isDraggingImage
                              ? 'border-[#07865F] bg-emerald-50/50'
                              : 'border-[#D1D5DB] hover:border-[#07865F]/60 bg-slate-50/50'
                          }`}
                        >
                          {imageUploading ? (
                            <div className="py-3 flex flex-col items-center gap-1.5 text-[#07865F]">
                              <Loader2 className="w-6 h-6 animate-spin" />
                              <span className="text-xs font-semibold">ছবি প্রসেস হচ্ছে...</span>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#07865F] flex items-center justify-center mx-auto">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-[#172033]">
                                  পিসি বা ফোনের গ্যালারি থেকে ছবি নির্বাচন করুন
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  JPG, PNG, WEBP ফাইল ড্র্যাগ করে ছেড়ে দিন অথবা নিচের বাটনে চাপুন
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => galleryInputRef.current?.click()}
                                  className="px-3.5 py-2 bg-[#07865F] hover:bg-[#066d4d] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                                >
                                  <Upload className="w-3.5 h-3.5" /> গ্যালারি / পিসি থেকে নিন
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cameraInputRef.current?.click()}
                                  className="px-3 py-2 bg-white border border-[#E5E7EB] hover:border-[#07865F] text-[#172033] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <Camera className="w-3.5 h-3.5 text-[#07865F]" /> ছবি তুলুন
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {showUrlInput && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            ছবির URL (JPG, PNG, WEBP)
                          </label>
                          <input
                            value={pImage.startsWith('data:') ? '' : pImage}
                            onChange={(e) => setPImage(e.target.value)}
                            placeholder="https://example.com/product.jpg"
                            className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">বিক্রির দাম (৳) *</label>
                        <input
                          type="number"
                          min="0"
                          required
                          value={pSelling}
                          onChange={(e) => setPSelling(e.target.value)}
                          className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                        />
                      </div>
                      {canViewFinancials && (
                        <div>
                          <label className="block font-semibold mb-1">কেনা দাম (৳)</label>
                          <input
                            type="number"
                            min="0"
                            value={pPurchase}
                            onChange={(e) => setPPurchase(e.target.value)}
                            className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">এখন কতটি আছে *</label>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            required
                            value={pStock}
                            onChange={(e) => setPStock(e.target.value)}
                            className="flex-1 px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                          />
                          <select
                            value={pUnit}
                            onChange={(e) => setPUnit(e.target.value)}
                            className="px-3 py-2.5 border border-[#E5E7EB] rounded-lg bg-white"
                          >
                            {mergedUnits.map((u) => (
                              <option key={u.id} value={u.name}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">কম হলে জানাবে</label>
                        <input
                          type="number"
                          min="0"
                          value={pLowAlert}
                          onChange={(e) => setPLowAlert(e.target.value)}
                          className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">এক পিসের ওজন (কেজি)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={pWeightKg}
                        onChange={(e) => setPWeightKg(e.target.value)}
                        className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setHasVariations(false)}
                        className={`p-3 rounded-xl border text-left ${
                          !hasVariations ? 'border-[#07865F] bg-emerald-50/40' : 'border-[#E5E7EB]'
                        }`}
                      >
                        <p className="font-bold">না, ভ্যারিয়েশন নেই</p>
                        <p className="text-[11px] text-slate-500">একটাই সাধারণ স্টক থাকবে</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasVariations(true);
                          if (variations.length === 0) regenerateVariations(varAttrs);
                        }}
                        className={`p-3 rounded-xl border text-left ${
                          hasVariations ? 'border-[#07865F] bg-emerald-50/40' : 'border-[#E5E7EB]'
                        }`}
                      >
                        <p className="font-bold">হ্যাঁ, ভ্যারিয়েশন আছে</p>
                        <p className="text-[11px] text-slate-500">সাইজ, রঙ বা ওজন অনুযায়ী দাম ও স্টক</p>
                      </button>
                    </div>

                    {hasVariations && (
                      <div className="space-y-3">
                        {varAttrs.map((attr, idx) => (
                          <div key={idx} className="grid grid-cols-5 gap-2">
                            <input
                              value={attr.name}
                              onChange={(e) => {
                                const next = [...varAttrs];
                                next[idx].name = e.target.value;
                                setVarAttrs(next);
                              }}
                              placeholder="ভ্যারিয়েশনের নাম (সাইজ)"
                              className="col-span-2 px-3 py-2 border border-[#E5E7EB] rounded-lg"
                            />
                            <input
                              value={attr.valuesText}
                              onChange={(e) => {
                                const next = [...varAttrs];
                                next[idx].valuesText = e.target.value;
                                setVarAttrs(next);
                                regenerateVariations(next);
                              }}
                              placeholder="S, M, L, XL"
                              className="col-span-3 px-3 py-2 border border-[#E5E7EB] rounded-lg"
                            />
                          </div>
                        ))}
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setVarAttrs([...varAttrs, { name: 'রঙ', valuesText: 'কালো, সাদা' }])}
                            className="text-xs font-semibold text-[#07865F]"
                          >
                            + আরেকটা ভ্যারিয়েশন যোগ করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => regenerateVariations(varAttrs)}
                            className="px-2.5 py-1 bg-slate-100 rounded text-[11px] font-semibold"
                          >
                            তালিকা আপডেট করুন
                          </button>
                        </div>

                        {/* Bulk Fill Row */}
                        <div className="p-2.5 bg-slate-50 rounded-lg border border-[#E5E7EB] flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-600">সবগুলোতে:</span>
                          <input
                            type="number"
                            placeholder="দাম"
                            value={bulkVarPrice}
                            onChange={(e) => setBulkVarPrice(e.target.value)}
                            className="w-24 px-2 py-1 border border-[#E5E7EB] rounded bg-white font-mono-num"
                          />
                          <input
                            type="number"
                            placeholder="স্টক"
                            value={bulkVarStock}
                            onChange={(e) => setBulkVarStock(e.target.value)}
                            className="w-20 px-2 py-1 border border-[#E5E7EB] rounded bg-white font-mono-num"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setVariations((prev) =>
                                prev.map((v) => ({
                                  ...v,
                                  sellingPrice: bulkVarPrice ? Number(bulkVarPrice) : v.sellingPrice,
                                  stockQty: bulkVarStock ? Number(bulkVarStock) : v.stockQty,
                                }))
                              );
                            }}
                            className="px-3 py-1 bg-[#07865F] text-white rounded font-semibold"
                          >
                            বসান
                          </button>
                        </div>

                        {/* Variation Matrix */}
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {variations.map((v, i) => (
                            <div
                              key={v.id}
                              className="grid grid-cols-12 gap-2 items-center p-2 border border-[#E5E7EB] rounded-lg"
                            >
                              <span className="col-span-5 font-semibold truncate">{v.label}</span>
                              <input
                                type="number"
                                value={v.sellingPrice}
                                onChange={(e) => {
                                  const next = [...variations];
                                  next[i].sellingPrice = Number(e.target.value) || 0;
                                  setVariations(next);
                                }}
                                className="col-span-4 px-2 py-1 border border-[#E5E7EB] rounded font-mono-num"
                                placeholder="দাম"
                              />
                              <input
                                type="number"
                                value={v.stockQty}
                                onChange={(e) => {
                                  const next = [...variations];
                                  next[i].stockQty = Number(e.target.value) || 0;
                                  setVariations(next);
                                }}
                                className="col-span-3 px-2 py-1 border border-[#E5E7EB] rounded font-mono-num"
                                placeholder="স্টক"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block font-semibold mb-1">ছোট ডিটেইলস</label>
                      <textarea
                        rows={3}
                        value={pDesc}
                        onChange={(e) => setPDesc(e.target.value)}
                        placeholder="প্রোডাক্টের কাপড়, মান বা বৈশিষ্ট্য লিখুন..."
                        className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">ব্র্যান্ড</label>
                      <div className="flex gap-2">
                        <select
                          value={pBrand}
                          onChange={(e) => setPBrand(e.target.value)}
                          className="flex-1 px-3 py-2.5 border border-[#E5E7EB] rounded-lg bg-white"
                        >
                          <option value="">ব্র্যান্ড বেছে নিন (ঐচ্ছিক)</option>
                          {brandOptions.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setQuickBrandModal(true)}
                          className="px-3 py-2 border border-[#E5E7EB] hover:border-[#07865F] rounded-lg text-[#07865F] font-bold"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">প্রোডাক্ট কোড (SKU) *</label>
                        <input
                          value={pSku}
                          onChange={(e) => setPSku(e.target.value)}
                          className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">বারকোড (ঐচ্ছিক)</label>
                        <input
                          value={pBarcode}
                          onChange={(e) => setPBarcode(e.target.value)}
                          className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg font-mono-num"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Right Preview Card */}
              <div className="bg-[#F4F6F9] border-l border-[#E5E7EB] p-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">প্রিভিউ</p>
                  <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-sm">
                    <div className="h-36 bg-slate-100 flex items-center justify-center">
                      {pImage ? (
                        <img src={pImage} alt={pName} className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-slate-300" />
                      )}
                    </div>
                    <div className="p-3.5 space-y-1.5">
                      <span className="text-[10px] px-2 py-0.5 bg-emerald-50 text-[#07865F] rounded font-semibold">
                        {pCategory}
                      </span>
                      <p className="font-bold text-sm text-[#172033] truncate">{pName || 'প্রোডাক্টের নাম'}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono-num font-bold text-base text-[#07865F]">
                          {formatBDT(Number(pSelling) || 0)}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono-num">
                          স্টক: {hasVariations ? variations.reduce((s, v) => s + v.stockQty, 0) : pStock} {pUnit}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Wizard Footer Navigation */}
                <div className="pt-4 mt-4 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                  {wizardStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                      className="px-3 py-2 border border-[#E5E7EB] bg-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> পেছনে
                    </button>
                  ) : (
                    <span />
                  )}

                  {wizardStep < 4 ? (
                    <button
                      type="button"
                      onClick={() => setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
                      className="px-4 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    >
                      পরবর্তী ধাপ <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
                    >
                      {saving ? 'সেভ হচ্ছে...' : 'প্রোডাক্ট সেভ করুন'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Category Modal & Categories Tab Modal */}
      {(catModalOpen || quickCatModal) && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ক্যাটাগরি</h3>
              <button
                type="button"
                onClick={() => {
                  setCatModalOpen(false);
                  setQuickCatModal(false);
                }}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddCategory} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">নাম *</label>
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="যেমন: শীতের কালেকশন"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">কোন ক্যাটাগরির ভেতরে</label>
                <select
                  value={newCatParent}
                  onChange={(e) => setNewCatParent(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">মূল ক্যাটাগরি</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">ক্রম</label>
                <input
                  type="number"
                  value={newCatOrder}
                  onChange={(e) => setNewCatOrder(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCatModalOpen(false);
                    setQuickCatModal(false);
                  }}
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

      {/* Quick Brand Modal & Brands Tab Modal */}
      {(brandModalOpen || quickBrandModal) && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-sm w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ব্র্যান্ড</h3>
              <button
                type="button"
                onClick={() => {
                  setBrandModalOpen(false);
                  setQuickBrandModal(false);
                }}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddBrand} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">ব্র্যান্ডের নাম *</label>
                <input
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="যেমন: Aarong, Apex"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBrandModalOpen(false);
                    setQuickBrandModal(false);
                  }}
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

      {/* New Unit Modal */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-sm w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ইউনিট</h3>
              <button type="button" onClick={() => setUnitModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddUnit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">ইউনিটের নাম *</label>
                <input
                  required
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  placeholder="যেমন: ডজন"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">ছোট নাম</label>
                <input
                  value={newUnitShort}
                  onChange={(e) => setNewUnitShort(e.target.value)}
                  placeholder="যেমন: ডজন"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <label className="flex items-center justify-between p-2.5 border border-[#E5E7EB] rounded-lg cursor-pointer">
                <span>ভগ্নাংশ চলবে (যেমন ১.৫)?</span>
                <input
                  type="checkbox"
                  checked={newUnitFraction}
                  onChange={(e) => setNewUnitFraction(e.target.checked)}
                  className="accent-[#07865F]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUnitModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold">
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

      {/* Stock Adjustment Modal */}
      {stockModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">স্টক আপডেট: {stockModalProduct.name}</h3>
              <button type="button" onClick={() => setStockModalProduct(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAdjustStock} className="mt-4 space-y-3 text-xs">
              <p className="text-slate-500">
                বর্তমান স্টক:{' '}
                <span className="font-mono-num font-bold text-[#172033]">
                  {stockModalProduct.stockQty} {stockModalProduct.unit || 'পিস'}
                </span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['stock_in', 'স্টক ইন (+)'],
                    ['stock_out', 'স্টক আউট (-)'],
                    ['adjustment', 'সমন্বয় (+)'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStockType(k)}
                    className={`py-2 rounded-lg font-semibold border ${
                      stockType === k ? 'bg-[#07865F] text-white border-[#07865F]' : 'border-[#E5E7EB]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div>
                <label className="block font-semibold mb-1">পরিমাণ *</label>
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
                <label className="block font-semibold mb-1">নোট</label>
                <input
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="যেমন: নতুন লট এসেছে"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockModalProduct(null)}
                  className="px-4 py-2 border border-[#E5E7EB] rounded-lg font-semibold"
                >
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white rounded-lg font-semibold">
                  আপডেট করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
