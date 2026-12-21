import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Globe,
  ExternalLink,
  Copy,
  RefreshCw,
  Megaphone,
  Plus,
  Trash2,
  Download,
  ShoppingBag,
  FileText,
  Layers,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Monitor,
  ArrowUp,
  ArrowDown,
  Edit3,
  X,
  Search,
  Settings,
  Eye,
  Maximize2,
  Image as ImageIcon,
  Pencil,
  Truck,
  RotateCcw,
  FileCheck2,
  Banknote,
  Home,
  LayoutGrid,
  PackageSearch,
  User,
  Menu,
  ArrowRight,
  Check,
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
import { createSafeId, exportToCSV, formatBDT, formatDateBD } from '../../lib/formatters';
import { syncAllPublicProducts, syncPublicStoreDoc } from '../../lib/storeSync';
import { LandingPageRecord, OrderItem, Store, StorePageRecord } from '../../types';

interface PublicStoreOrder {
  id: string;
  storeId: string;
  orderNumber?: string;
  customerName: string;
  customerPhone: string;
  address: string;
  district?: string;
  deliveryZone?: string;
  totalAmount: number;
  deliveryCharge?: number;
  items: OrderItem[];
  notes?: string;
  createdAt?: { toDate: () => Date };
}

type ShopTab = 'settings' | 'pages' | 'landing' | 'checkout' | 'payments';

const THEME_PRESETS = [
  {
    id: 'noir' as const,
    name: 'নোয়ার',
    color: '#111827',
    accent: '#F5F5F4',
    desc: 'কালো আর আইভরি, পোশাক আর ফ্যাশনের জন্য',
  },
  {
    id: 'emerald' as const,
    name: 'এমেরাল্ড',
    color: '#07865F',
    accent: '#D97706',
    desc: 'গাঢ় সবুজ আর সোনালি, প্রিমিয়াম পণ্য আর পারফিউমের জন্য',
  },
  {
    id: 'heritage' as const,
    name: 'ঐতিহ্য',
    color: '#7C2D12',
    accent: '#D97706',
    desc: 'মেরুন আর সোনালি, শাড়ি, পাঞ্জাবি আর তাঁতের জন্য',
  },
  {
    id: 'rose' as const,
    name: 'রোজ',
    color: '#BE185D',
    accent: '#FBCFE8',
    desc: 'নরম গোলাপি, বিউটি আর কসমেটিকসের জন্য',
  },
  {
    id: 'gadget' as const,
    name: 'গ্যাজেট',
    color: '#1E3A8A',
    accent: '#38BDF8',
    desc: 'গাঢ় আর ঝকঝকে, মোবাইল আর ইলেকট্রনিক্সের জন্য',
  },
];

const COLOR_SWATCHES = [
  { label: 'নীল', color: '#1E3A8A' },
  { label: 'টিল', color: '#0D9488' },
  { label: 'সবুজ', color: '#07865F' },
  { label: 'মেরুন', color: '#9F1239' },
  { label: 'বাদামি', color: '#92400E' },
  { label: 'ধূসর', color: '#334155' },
  { label: 'কালো', color: '#111827' },
];

const BENGALI_FONTS = [
  { id: 'Noto Sans Bengali', label: 'Noto Sans Bengali' },
  { id: 'Hind Siliguri', label: 'Hind Siliguri' },
  { id: 'Anek Bangla', label: 'Anek Bangla' },
  { id: 'Baloo Da 2', label: 'Baloo Da 2' },
  { id: 'Mina', label: 'Mina' },
  { id: 'Noto Serif Bengali', label: 'Noto Serif Bengali' },
];

const DEFAULT_SYSTEM_PAGES = [
  {
    title: 'আমাদের সম্পর্কে',
    slug: 'about',
    content: 'আমরা সারা বাংলাদেশে বিশ্বস্ততার সাথে মানসম্মত পণ্য হোম ডেলিভারি দিয়ে থাকি।',
  },
  {
    title: 'গোপনীয়তা নীতি',
    slug: 'privacy',
    content: 'কাস্টমারের নাম, মোবাইল নম্বর ও ঠিকানা শুধুমাত্র ডেলিভারির কাজে ব্যবহৃত হয়।',
  },
  {
    title: 'ফেরত নীতি',
    slug: 'return-policy',
    content: 'পণ্য ডেলিভারির সময় ডেলিভারি ম্যানের সামনে চেক করে নেওয়ার সুযোগ রয়েছে।',
  },
  {
    title: 'শর্তাবলী',
    slug: 'terms',
    content: 'অর্ডার কনফার্ম করার পর ২-৫ কর্মদিবসের মধ্যে ডেলিভারি সম্পন্ন হয়।',
  },
];

function compressImageFile(file: File, maxDim: number, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ছবি ফাইল দিন'));
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(16, Math.round(img.width * ratio));
        const h = Math.max(16, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > maxBytes) {
          dataUrl = canvas.toDataURL('image/webp', 0.82);
        }
        if (dataUrl.length > maxBytes) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > maxBytes) {
          reject(new Error('ছবির সাইজ অনেক বড়, ছোট ছবি দিন।'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const OnlineShopPage: React.FC = () => {
  const { activeStore, user, refreshStores } = useAuth();
  const { products, createOrder } = useStoreData();
  const { showToast, confirmAction } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [shopTab, setShopTab] = useState<ShopTab>('settings');

  // Settings & Live Preview State
  const [tagline, setTagline] = useState(activeStore?.storefrontTagline || '');
  const [themePreset, setThemePreset] = useState<'noir' | 'emerald' | 'heritage' | 'rose' | 'gadget'>(
    activeStore?.storefrontThemePreset || 'gadget'
  );
  const [themeColor, setThemeColor] = useState(activeStore?.storefrontTheme || '#1E3A8A');
  const [fontFamily, setFontFamily] = useState(activeStore?.storefrontFont || 'Noto Sans Bengali');
  const [heroLayout, setHeroLayout] = useState<'banner' | 'split' | 'minimal'>(
    activeStore?.storefrontHeroLayout || 'banner'
  );
  const [logoUrl, setLogoUrl] = useState(activeStore?.logoUrl || '');
  const [faviconUrl, setFaviconUrl] = useState(activeStore?.faviconUrl || '');
  const [announcementEnabled, setAnnouncementEnabled] = useState(activeStore?.announcementEnabled ?? false);
  const [announcementText, setAnnouncementText] = useState(
    activeStore?.announcementText || 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি চলছে!'
  );
  const [socialFacebook, setSocialFacebook] = useState(activeStore?.socialFacebook || '');
  const [socialInstagram, setSocialInstagram] = useState(activeStore?.socialInstagram || '');
  const [socialWhatsapp, setSocialWhatsapp] = useState(activeStore?.socialWhatsapp || '');
  const [seoTitle, setSeoTitle] = useState(activeStore?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(activeStore?.seoDescription || '');
  const [fbPixelId, setFbPixelId] = useState(activeStore?.fbPixelId || '');
  const [enabled, setEnabled] = useState(activeStore?.storefrontEnabled ?? true);
  const [syncing, setSyncing] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);

  const [storefrontOrders, setStorefrontOrders] = useState<PublicStoreOrder[]>([]);

  // Store Pages CRUD
  const [storePages, setStorePages] = useState<StorePageRecord[]>([]);
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<StorePageRecord | null>(null);
  const [pgTitle, setPgTitle] = useState('');
  const [pgSlug, setPgSlug] = useState('');
  const [pgContent, setPgContent] = useState('');

  // Landing Pages & Visual Builder
  const [landingPages, setLandingPages] = useState<LandingPageRecord[]>([]);
  const [builderLp, setBuilderLp] = useState<LandingPageRecord | null>(null);
  const [builderViewport, setBuilderViewport] = useState<'phone' | 'desktop'>('phone');
  const [newLpModalOpen, setNewLpModalOpen] = useState(false);
  const [newLpTitle, setNewLpTitle] = useState('');
  const [newLpProductId, setNewLpProductId] = useState('');

  // Checkout settings
  const [inDhaka, setInDhaka] = useState(String(activeStore?.deliveryInsideDhaka ?? 60));
  const [suburb, setSuburb] = useState(String(activeStore?.deliverySuburbs ?? 100));
  const [outDhaka, setOutDhaka] = useState(String(activeStore?.deliveryOutsideDhaka ?? 120));

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && ['settings', 'pages', 'landing', 'checkout', 'payments'].includes(t)) {
      setShopTab(t as ShopTab);
    }
  }, [searchParams]);

  useEffect(() => {
    if (activeStore) {
      setTagline(activeStore.storefrontTagline || '');
      setThemePreset(activeStore.storefrontThemePreset || 'gadget');
      setThemeColor(activeStore.storefrontTheme || '#1E3A8A');
      setFontFamily(activeStore.storefrontFont || 'Noto Sans Bengali');
      setHeroLayout(activeStore.storefrontHeroLayout || 'banner');
      setLogoUrl(activeStore.logoUrl || '');
      setFaviconUrl(activeStore.faviconUrl || '');
      setAnnouncementEnabled(activeStore.announcementEnabled ?? false);
      setAnnouncementText(activeStore.announcementText || 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি চলছে!');
      setSocialFacebook(activeStore.socialFacebook || '');
      setSocialInstagram(activeStore.socialInstagram || '');
      setSocialWhatsapp(activeStore.socialWhatsapp || '');
      setSeoTitle(activeStore.seoTitle || '');
      setSeoDescription(activeStore.seoDescription || '');
      setFbPixelId(activeStore.fbPixelId || '');
      setEnabled(activeStore.storefrontEnabled ?? true);
      setInDhaka(String(activeStore.deliveryInsideDhaka ?? 60));
      setSuburb(String(activeStore.deliverySuburbs ?? 100));
      setOutDhaka(String(activeStore.deliveryOutsideDhaka ?? 120));
    }
  }, [activeStore]);

  useEffect(() => {
    if (!activeStore?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'landing_pages'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => setLandingPages(snap.docs.map((d) => d.data() as LandingPageRecord)),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'stores', activeStore.id, 'store_pages'), orderBy('createdAt', 'desc'), limit(25)),
      (snap) => setStorePages(snap.docs.map((d) => d.data() as StorePageRecord)),
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [activeStore?.id]);

  useEffect(() => {
    if (!activeStore?.slug) return;
    const q = query(
      collection(db, 'public_stores', activeStore.slug, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => setStorefrontOrders(snap.docs.map((d) => d.data() as PublicStoreOrder)),
      () => {}
    );
  }, [activeStore?.slug]);

  if (!activeStore || !user) return null;

  const shopPath = `/shop/${activeStore.slug}`;
  const shopUrl = `${window.location.origin}${shopPath}`;

  const saveStorefrontConfig = async (overrides?: {
    preset?: typeof themePreset;
    color?: string;
    silentToast?: boolean;
  }) => {
    const nextPreset = overrides?.preset ?? themePreset;
    const nextColor = overrides?.color ?? themeColor;
    setSyncing(true);
    try {
      const storePatch = {
        storefrontEnabled: enabled,
        storefrontTheme: nextColor,
        storefrontThemePreset: nextPreset,
        storefrontFont: fontFamily,
        storefrontHeroLayout: heroLayout,
        storefrontTagline: tagline.trim(),
        logoUrl,
        faviconUrl,
        announcementEnabled,
        announcementText: announcementText.trim(),
        socialFacebook: socialFacebook.trim(),
        socialInstagram: socialInstagram.trim(),
        socialWhatsapp: socialWhatsapp.trim(),
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
        fbPixelId: fbPixelId.trim(),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'stores', activeStore.id), storePatch);

      const updatedStore = { ...activeStore, ...storePatch } as unknown as Store;
      await syncAllPublicProducts(updatedStore, products);
      await refreshStores();
      if (!overrides?.silentToast) {
        showToast('অনলাইন দোকান সেভ ও পাবলিশ হয়েছে!', 'success');
      }
      return true;
    } catch (err) {
      showToast('সেভ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
      handleFirestoreError(err, OperationType.WRITE, `public_stores/${activeStore.slug}`);
      return false;
    } finally {
      setSyncing(false);
    }
  };

  const handleVisitShop = async (presetOverride?: (typeof THEME_PRESETS)[number]) => {
    if (presetOverride) {
      setThemePreset(presetOverride.id);
      setThemeColor(presetOverride.color);
      await saveStorefrontConfig({
        preset: presetOverride.id,
        color: presetOverride.color,
        silentToast: true,
      });
    } else {
      setSyncing(true);
      try {
        await syncAllPublicProducts(
          {
            ...activeStore,
            storefrontEnabled: enabled,
            storefrontTheme: themeColor,
            storefrontThemePreset: themePreset,
            storefrontFont: fontFamily,
            storefrontHeroLayout: heroLayout,
            storefrontTagline: tagline.trim(),
            logoUrl,
            faviconUrl,
            announcementEnabled,
            announcementText: announcementText.trim(),
          },
          products
        );
      } catch {
        // Storefront has owner fallback too
      } finally {
        setSyncing(false);
      }
    }
    navigate(shopPath);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'favicon'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(
        file,
        kind === 'logo' ? 420 : 128,
        kind === 'logo' ? 350000 : 200000
      );
      if (kind === 'logo') {
        setLogoUrl(dataUrl);
        showToast('লোগো যুক্ত হয়েছে। সেভ করুন চাপুন।', 'success');
      } else {
        setFaviconUrl(dataUrl);
        showToast('ফেভিকন যুক্ত হয়েছে। সেভ করুন চাপুন।', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportPublicOrder = async (po: PublicStoreOrder) => {
    await createOrder({
      customerName: po.customerName,
      customerPhone: po.customerPhone,
      address: po.address,
      district: po.district || 'ঢাকা',
      source: 'website',
      items: po.items,
      discount: 0,
      deliveryCharge: po.deliveryCharge ?? activeStore.deliveryInsideDhaka ?? 60,
      advancePaid: 0,
      paymentMethod: 'cod',
      notes: po.notes || 'অনলাইন শপ থেকে আগত অর্ডার',
      status: 'Pending',
    });
    await deleteDoc(doc(db, 'public_stores', activeStore.slug, 'orders', po.id));
    showToast('স্টোরফ্রন্ট অর্ডার মূল অর্ডার লিস্টে যুক্ত হয়েছে!', 'success');
  };

  const handleExportFbCatalog = () => {
    exportToCSV(
      `${activeStore.slug}_facebook_catalog`,
      ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand'],
      products.map((p) => [
        p.sku,
        p.name,
        p.description || p.name,
        p.stockQty > 0 ? 'in stock' : 'out of stock',
        'new',
        `${p.sellingPrice} BDT`,
        shopUrl,
        p.imageUrl || '',
        activeStore.name,
      ])
    );
    showToast('Facebook Catalog CSV ডাউনলোড হয়েছে', 'success');
  };

  // Store Pages CRUD
  const handleInitDefaultPages = async () => {
    for (const def of DEFAULT_SYSTEM_PAGES) {
      const exists = storePages.some((p) => p.slug === def.slug);
      if (exists) continue;
      const id = createSafeId('pg');
      await setDoc(doc(db, 'stores', activeStore.id, 'store_pages', id), {
        id,
        storeId: activeStore.id,
        title: def.title,
        slug: def.slug,
        content: def.content,
        active: true,
        isSystem: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    showToast('ডিফল্ট পেজগুলো তৈরি হয়েছে!', 'success');
  };

  const openPageModal = (pg?: StorePageRecord) => {
    if (pg) {
      setEditingPage(pg);
      setPgTitle(pg.title);
      setPgSlug(pg.slug);
      setPgContent(pg.content);
    } else {
      setEditingPage(null);
      setPgTitle('');
      setPgSlug('');
      setPgContent('');
    }
    setPageModalOpen(true);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgTitle.trim()) return;
    const slug =
      pgSlug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') || `page-${Date.now().toString().slice(-4)}`;
    if (editingPage) {
      await updateDoc(doc(db, 'stores', activeStore.id, 'store_pages', editingPage.id), {
        title: pgTitle.trim(),
        slug,
        content: pgContent.trim(),
        updatedAt: serverTimestamp(),
      });
      showToast('পেজ আপডেট হয়েছে!', 'success');
    } else {
      const id = createSafeId('pg');
      await setDoc(doc(db, 'stores', activeStore.id, 'store_pages', id), {
        id,
        storeId: activeStore.id,
        title: pgTitle.trim(),
        slug,
        content: pgContent.trim(),
        active: true,
        isSystem: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('নতুন পেজ তৈরি হয়েছে!', 'success');
    }
    setPageModalOpen(false);
  };

  // Landing Page Builder Handlers
  const handleCreateLandingPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLpTitle.trim()) return;
    const id = createSafeId('lp');
    const slug =
      newLpTitle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || id;
    const chosenProd = products.find((p) => p.id === newLpProductId) || products[0];
    const lp: LandingPageRecord = {
      id,
      storeId: activeStore.id,
      title: newLpTitle.trim(),
      slug,
      productId: chosenProd?.id || '',
      status: 'draft',
      blocks: [
        {
          id: 'blk_hero',
          type: 'hero',
          heading: newLpTitle.trim(),
          subheading: chosenProd ? `${chosenProd.name} — মাত্র ${formatBDT(chosenProd.sellingPrice)}` : 'বিশেষ অফার',
        },
        {
          id: 'blk_features',
          type: 'features',
          heading: 'কেন আমাদের পণ্য সেরা?',
          items: ['১০০% অরিজিনাল পণ্য', 'সারা দেশে দ্রুত হোম ডেলিভারি', 'পণ্য হাতে পেয়ে টাকা পরিশোধ'],
        },
        {
          id: 'blk_order',
          type: 'order_form',
          heading: 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন',
          subheading: 'কোনো অগ্রিম লাগবে না',
        },
      ],
      views: 0,
      ordersCount: 0,
    };
    await setDoc(doc(db, 'stores', activeStore.id, 'landing_pages', id), {
      ...lp,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewLpModalOpen(false);
    setNewLpTitle('');
    setBuilderLp(lp);
    showToast('নতুন ল্যান্ডিং পেজ তৈরি হয়েছে!', 'success');
  };

  const handleSaveBuilder = async () => {
    if (!builderLp) return;
    await updateDoc(doc(db, 'stores', activeStore.id, 'landing_pages', builderLp.id), {
      title: builderLp.title,
      status: builderLp.status,
      blocks: builderLp.blocks,
      updatedAt: serverTimestamp(),
    });
    showToast('ল্যান্ডিং পেজ ডিজাইন সেভ হয়েছে!', 'success');
  };

  const handleMoveBlock = (idx: number, dir: -1 | 1) => {
    if (!builderLp) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= builderLp.blocks.length) return;
    const nextBlocks = [...builderLp.blocks];
    const [moved] = nextBlocks.splice(idx, 1);
    nextBlocks.splice(nextIdx, 0, moved);
    setBuilderLp({ ...builderLp, blocks: nextBlocks });
  };

  const handleAddBlock = (type: LandingPageRecord['blocks'][number]['type']) => {
    if (!builderLp) return;
    const labels: Record<typeof type, { heading: string; sub: string }> = {
      hero: { heading: 'নতুন হিরো ব্যানার', sub: 'আকর্ষণীয় অফার শিরোনাম' },
      features: { heading: 'পণ্যের বিশেষ বৈশিষ্ট্য', sub: 'কাস্টমারদের জন্য মূল সুবিধা' },
      reviews: { heading: 'কাস্টমার রিভিউ', sub: 'সন্তুষ্ট ক্রেতাদের মতামত' },
      countdown: { heading: 'অফার শেষ হতে বাকি!', sub: 'সীমিত সময়ের জন্য বিশেষ ছাড়' },
      order_form: { heading: 'দ্রুত অর্ডার ফর্ম', sub: 'নাম, মোবাইল ও ঠিকানা দিন' },
    };
    setBuilderLp({
      ...builderLp,
      blocks: [
        ...builderLp.blocks,
        {
          id: `blk_${Date.now()}`,
          type,
          heading: labels[type].heading,
          subheading: labels[type].sub,
          items: type === 'features' ? ['বৈশিষ্ট্য ১', 'বৈশিষ্ট্য ২'] : undefined,
        },
      ],
    });
  };

  const handleSaveCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'stores', activeStore.id), {
        deliveryInsideDhaka: Number(inDhaka) || 60,
        deliverySuburbs: Number(suburb) || 100,
        deliveryOutsideDhaka: Number(outDhaka) || 120,
        updatedAt: serverTimestamp(),
      });
      await syncPublicStoreDoc(activeStore, {
        deliveryInsideDhaka: Number(inDhaka) || 60,
        deliverySuburbs: Number(suburb) || 100,
        deliveryOutsideDhaka: Number(outDhaka) || 120,
      });
      await refreshStores();
      showToast('চেকআউট ও ডেলিভারি চার্জ সেভ হয়েছে!', 'success');
    } catch {
      showToast('সেভ করতে সমস্যা হয়েছে।', 'error');
    }
  };

  const previewCategories = Array.from(
    new Set(products.map((p) => p.category).filter(Boolean))
  ).slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#172033]">অনলাইন দোকান</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            দোকানের থিম, লোগো, রং, বাংলা ফন্ট, পেজ ও ল্যান্ডিং পেজ পরিচালনা করুন
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(shopUrl);
              showToast('শপ লিংক কপি হয়েছে!', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:bg-slate-50"
          >
            <Copy className="w-3.5 h-3.5" /> লিংক কপি
          </button>
          <button
            type="button"
            onClick={handleExportFbCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-semibold hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Facebook Catalog
          </button>
          <button
            type="button"
            onClick={() => handleVisitShop()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07865F] text-white rounded-lg text-xs font-semibold hover:bg-[#066f4e] disabled:opacity-60"
          >
            <ExternalLink className="w-3.5 h-3.5" /> শপ ভিজিট করুন
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['settings', 'দোকানের সেটিংস'],
            ['pages', `পেজসমূহ (${storePages.length})`],
            ['landing', `ল্যান্ডিং পেজ (${landingPages.length})`],
            ['checkout', 'চেকআউট সেটিংস'],
            ['payments', 'পেমেন্টের মাধ্যম'],
          ] as [ShopTab, string][]
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setShopTab(k);
              setBuilderLp(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              shopTab === k ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB] text-slate-600 hover:bg-slate-50'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB: SETTINGS WITH LIVE PREVIEW */}
      {shopTab === 'settings' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left Settings Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* 1. Theme Presets Card */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#172033]">দোকানের থিম</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    একটা থিম সিলেক্ট করুন, দোকানের রং, ফন্ট আর ডিজাইন একসাথে বদলে যাবে। পরে নিচ থেকে রং আর ফন্ট নিজের মতো বদলাতে পারবেন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleVisitShop()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> বড় করে দেখুন
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
                {THEME_PRESETS.map((preset) => {
                  const selected = themePreset === preset.id;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => {
                        setThemePreset(preset.id);
                        setThemeColor(preset.color);
                      }}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between cursor-pointer transition-all ${
                        selected
                          ? 'border-[#07865F] ring-2 ring-[#07865F]/20 bg-emerald-50/20'
                          : 'border-[#E5E7EB] hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div>
                        {/* Mini Website Wireframe Illustration */}
                        <div className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 mb-2.5">
                          <div className="h-3 bg-white border-b border-slate-200 px-1.5 flex items-center justify-between">
                            <span className="w-5 h-1 rounded-full bg-slate-300" />
                            <span className="w-3 h-1 rounded-full bg-slate-200" />
                          </div>
                          <div
                            style={{ backgroundColor: preset.color }}
                            className="p-2 text-white flex items-center justify-between gap-1.5"
                          >
                            <div className="space-y-1">
                              <p className="text-[7px] font-bold leading-none">নতুন কালেকশন</p>
                              <span
                                style={{ backgroundColor: preset.accent }}
                                className="inline-block w-7 h-1.5 rounded-sm opacity-90"
                              />
                            </div>
                            <div className="w-7 h-7 rounded bg-white/15 border border-white/25 shrink-0" />
                          </div>
                          <div className="grid grid-cols-4 gap-1 p-1.5 bg-white">
                            {[1, 2, 3, 4].map((n) => (
                              <div key={n} className="space-y-0.5">
                                <div className="h-4 rounded-sm bg-slate-100" />
                                <div className="h-1 bg-slate-200 rounded-full w-3/4" />
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#172033]">{preset.name}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.color }} />
                            <span className="w-2.5 h-2.5 rounded-full border border-slate-200" style={{ backgroundColor: preset.accent }} />
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{preset.desc}</p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVisitShop(preset);
                        }}
                        className="mt-2.5 w-full py-1.5 border border-[#E5E7EB] rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1"
                      >
                        <Eye className="w-3 h-3" /> দেখুন
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Logo, Color & Font Card */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#172033]">লোগো, রং ও ফন্ট</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    লোগো, ট্যাবের ছোট আইকন, রং আর দোকানের লেখার ফন্ট
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard/settings?section=stores')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="w-3.5 h-3.5" /> দোকানের সেটিংস
                </button>
              </div>

              <div className="grid md:grid-cols-12 gap-5 items-start">
                {/* Logo */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="block font-semibold text-[#172033]">লোগো</label>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleUploadImage(e, 'logo')}
                    className="hidden"
                  />
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full h-24 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 overflow-hidden p-2"
                    >
                      {logoUrl ? (
                        <img src={logoUrl} alt="Store Logo" className="max-h-16 max-w-full object-contain" />
                      ) : (
                        <>
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                          <span className="text-[11px] font-medium text-slate-500">ছবি দিন</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-500 hover:text-[#07865F]"
                      title="লোগো পরিবর্তন"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        className="mt-1 text-[11px] text-red-500 hover:underline"
                      >
                        লোগো সরান
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">PNG, JPG বা WebP · 1 MB পর্যন্ত</p>
                </div>

                {/* Favicon */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="block font-semibold text-[#172033]">ছোট আইকন (ফেভিকন)</label>
                  <input
                    ref={faviconInputRef}
                    type="file"
                    accept="image/png,image/x-icon,image/jpeg,image/webp"
                    onChange={(e) => handleUploadImage(e, 'favicon')}
                    className="hidden"
                  />
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => faviconInputRef.current?.click()}
                      className="w-full h-24 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 overflow-hidden p-2"
                    >
                      {faviconUrl ? (
                        <img src={faviconUrl} alt="Favicon" className="w-10 h-10 object-contain rounded" />
                      ) : (
                        <>
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                          <span className="text-[11px] font-medium text-slate-500">ছবি দিন</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => faviconInputRef.current?.click()}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-500 hover:text-[#07865F]"
                      title="ফেভিকন পরিবর্তন"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    {faviconUrl && (
                      <button
                        type="button"
                        onClick={() => setFaviconUrl('')}
                        className="mt-1 text-[11px] text-red-500 hover:underline"
                      >
                        আইকন সরান
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">চারকোনা PNG বা ICO · 256 KB পর্যন্ত</p>
                </div>

                {/* Primary Color Swatches */}
                <div className="md:col-span-6 space-y-2">
                  <label className="block font-semibold text-[#172033]">অনলাইন দোকানের রং</label>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {COLOR_SWATCHES.map((sw) => {
                      const active = themeColor.toUpperCase() === sw.color.toUpperCase();
                      return (
                        <button
                          key={sw.color}
                          type="button"
                          onClick={() => setThemeColor(sw.color)}
                          className="flex flex-col items-center gap-1 group"
                        >
                          <span
                            style={{ backgroundColor: sw.color }}
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                              active ? 'ring-2 ring-offset-2 ring-[#1E3A8A] scale-105' : 'group-hover:scale-105'
                            }`}
                          >
                            {active && <Check className="w-4 h-4 text-white" />}
                          </span>
                          <span className={`text-[10px] ${active ? 'font-bold text-[#172033]' : 'text-slate-500'}`}>
                            {sw.label}
                          </span>
                        </button>
                      );
                    })}

                    <label className="flex flex-col items-center gap-1 cursor-pointer">
                      <span
                        className="w-8 h-8 rounded-full border border-slate-200 shadow-inner flex items-center justify-center overflow-hidden"
                        style={{
                          background:
                            'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
                        }}
                      >
                        <input
                          type="color"
                          value={themeColor}
                          onChange={(e) => setThemeColor(e.target.value)}
                          className="opacity-0 w-full h-full cursor-pointer"
                        />
                      </span>
                      <span className="text-[10px] text-slate-500">পছন্দের রং</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-500 pt-1">
                    রংয়ের কোড · <span className="font-mono-num font-bold text-[#172033]">{themeColor.toUpperCase()}</span>
                  </p>
                </div>
              </div>

              {/* Font Picker Grid */}
              <div className="space-y-2 pt-2">
                <label className="block font-semibold text-[#172033]">লেখার ফন্ট</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BENGALI_FONTS.map((f) => {
                    const active = fontFamily === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFontFamily(f.id)}
                        className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                          active
                            ? 'border-[#07865F] bg-emerald-50/40 ring-1 ring-[#07865F]/30'
                            : 'border-[#E5E7EB] hover:bg-slate-50 bg-white'
                        }`}
                      >
                        <span
                          className={`mt-1 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            active ? 'border-[#07865F]' : 'border-slate-300'
                          }`}
                        >
                          {active && <span className="w-2 h-2 rounded-full bg-[#07865F]" />}
                        </span>
                        <div style={{ fontFamily: f.id }} className="min-w-0">
                          <p className="text-sm font-bold text-[#172033]">আমার দোকান</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{f.label}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3. Hero Top, Tagline, Announcement, Social, SEO */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172033]">হোম পেজের উপরের অংশ ও SEO</h3>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="accent-[#07865F]"
                  />
                  <span className="font-semibold">অনলাইন শপ চালু</span>
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">দোকানের ট্যাগলাইন</label>
                  <input
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="পছন্দের প্রোডাক্টটি সিলেক্ট করুন, বিস্তারিত দেখে ঘরে বসেই অর্ডার করুন।"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">হিরো লেআউট</label>
                  <select
                    value={heroLayout}
                    onChange={(e) => setHeroLayout(e.target.value as typeof heroLayout)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="banner">সেন্টার ব্যানার (Banner)</option>
                    <option value="split">স্প্লিট কার্ড (Split)</option>
                    <option value="minimal">মিনিমাল হেডার (Minimal)</option>
                  </select>
                </div>
              </div>

              {/* Announcement Bar */}
              <div className="p-3 bg-slate-50 border border-[#E5E7EB] rounded-xl space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold">উপরের অ্যানাউন্সমেন্ট বার</span>
                  <input
                    type="checkbox"
                    checked={announcementEnabled}
                    onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                    className="accent-[#07865F]"
                  />
                </label>
                {announcementEnabled && (
                  <input
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder="যেমন: ১৫০০ টাকার অর্ডারে ফ্রি ডেলিভারি!"
                    className="w-full px-3 py-2 bg-white border border-[#E5E7EB] rounded-lg"
                  />
                )}
              </div>

              {/* Social Links */}
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Facebook পেজ</label>
                  <input
                    value={socialFacebook}
                    onChange={(e) => setSocialFacebook(e.target.value)}
                    placeholder="https://fb.com/..."
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Instagram</label>
                  <input
                    value={socialInstagram}
                    onChange={(e) => setSocialInstagram(e.target.value)}
                    placeholder="https://instagram.com/..."
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">WhatsApp নম্বর</label>
                  <input
                    value={socialWhatsapp}
                    onChange={(e) => setSocialWhatsapp(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                  />
                </div>
              </div>

              {/* SEO & Pixel */}
              <div className="pt-2 border-t border-[#E5E7EB] space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">SEO Title</label>
                    <input
                      value={seoTitle}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      placeholder={`${activeStore.name}`}
                      className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Facebook Pixel ID</label>
                    <input
                      value={fbPixelId}
                      onChange={(e) => setFbPixelId(e.target.value)}
                      placeholder="123456789012345"
                      className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">SEO Meta Description</label>
                  <textarea
                    rows={2}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    placeholder="আপনার দোকানের সংক্ষিপ্ত বিবরণ যা Google সার্চে দেখা যাবে..."
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E7EB]">
                <div className="flex items-center gap-2 text-slate-500">
                  <Globe className="w-4 h-4 text-[#07865F]" />
                  <span className="font-mono-num text-[#07865F]">{shopUrl}</span>
                </div>
                <button
                  type="button"
                  onClick={() => saveStorefrontConfig()}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#07865F] text-white font-bold rounded-xl hover:bg-[#066f4e] disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
                </button>
              </div>
            </div>

            {/* Incoming Storefront Orders */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5">
              <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
                <ShoppingBag className="w-4 h-4 text-[#07865F]" /> ওয়েবসাইট থেকে আগত নতুন অর্ডার ({storefrontOrders.length})
              </h3>
              {storefrontOrders.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  ওয়েবসাইট স্টোরফ্রন্ট থেকে এখনো কোনো পেন্ডিং অর্ডার আসেনি
                </p>
              ) : (
                <div className="divide-y divide-[#E5E7EB] text-xs">
                  {storefrontOrders.map((po) => (
                    <div key={po.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-[#172033]">
                          {po.customerName} · <span className="font-mono-num">{po.customerPhone}</span>
                          {po.orderNumber && (
                            <span className="ml-2 px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-mono-num">
                              {po.orderNumber}
                            </span>
                          )}
                        </p>
                        <p className="text-slate-500">
                          {po.address} ({po.district || 'ঢাকা'}) · {formatDateBD(po.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-bold text-[#07865F]">{formatBDT(po.totalAmount)}</span>
                        <button
                          type="button"
                          onClick={() => handleImportPublicOrder(po)}
                          className="px-3 py-1.5 bg-[#07865F] text-white font-semibold rounded-lg"
                        >
                          মূল অর্ডারে যোগ করুন
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Right-Hand Live Mobile Storefront Preview & Google SEO Snippet */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#07865F]" /> দোকানে যেমন দেখাবে
                </p>
                <button
                  type="button"
                  onClick={() => handleVisitShop()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E5E7EB] rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="w-3 h-3" /> দোকান দেখুন
                </button>
              </div>

              {/* Realistic Phone Preview matching Reference */}
              <div
                style={{ fontFamily }}
                className="mx-auto max-w-[310px] border-[4px] border-slate-800 rounded-[24px] overflow-hidden bg-[#F8FAFC] shadow-lg"
              >
                {announcementEnabled && announcementText && (
                  <div className="bg-[#0F172A] text-white text-[9px] text-center py-1 px-2 truncate">
                    {announcementText}
                  </div>
                )}

                {/* Mobile Top Header */}
                <div className="bg-white px-2.5 py-2 border-b border-slate-200 flex items-center gap-1.5">
                  {logoUrl ? (
                    <img src={logoUrl} alt={activeStore.name} className="h-4 max-w-[54px] object-contain shrink-0" />
                  ) : (
                    <span className="text-[11px] font-bold text-[#172033] truncate max-w-[65px]">{activeStore.name}</span>
                  )}
                  <div className="flex-1 bg-slate-100 rounded-md px-2 py-1 flex items-center gap-1 text-[9px] text-slate-400">
                    <Search className="w-2.5 h-2.5" />
                    <span className="truncate">প্রোডাক্ট খুঁজুন</span>
                  </div>
                  <Menu className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                </div>

                {/* Mobile Hero Banner */}
                <div className="p-2.5 bg-white">
                  <div
                    style={{
                      background: `linear-gradient(135deg, ${themeColor} 0%, #0B192C 100%)`,
                    }}
                    className="rounded-xl px-3 pt-4 pb-8 text-center text-white"
                  >
                    <p className="text-sm font-bold">{activeStore.name}</p>
                    <p className="text-[9px] text-white/80 mt-1 leading-relaxed">
                      {tagline || 'পছন্দের প্রোডাক্টটি সিলেক্ট করুন, বিস্তারিত দেখে ঘরে বসেই অর্ডার করুন। প্রোডাক্ট হাতে পেয়ে টাকা দেবেন।'}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-2.5 px-3 py-1 bg-white text-[#172033] rounded-md text-[9px] font-bold shadow">
                      প্রোডাক্ট দেখুন <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  {/* Overlapping 4 Trust Badges */}
                  <div className="-mt-4 mx-1 bg-white border border-slate-200 rounded-xl shadow-sm p-2.5 grid grid-cols-2 gap-2.5">
                    {[
                      { icon: Banknote, title: 'ক্যাশ অন ডেলিভারি', sub: 'প্রোডাক্ট হাতে পেয়ে টাকা দিন' },
                      { icon: Truck, title: 'সারা দেশে ডেলিভারি', sub: 'কুরিয়ারে আপনার ঠিকানায় পৌঁছে যাবে' },
                      { icon: RotateCcw, title: 'ফেরত নীতি', sub: 'কেনার আগে জেনে নিন' },
                      { icon: FileCheck2, title: 'সহজ অর্ডার', sub: 'শুধু নাম, মোবাইল ও ঠিকানা দিলেই অর্ডার হয়' },
                    ].map((b) => (
                      <div key={b.title} className="flex items-start gap-1.5">
                        <span className="w-5 h-5 rounded-md bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                          <b.icon className="w-3 h-3" style={{ color: themeColor }} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[8.5px] font-bold text-[#172033] leading-tight">{b.title}</p>
                          <p className="text-[7px] text-slate-400 leading-tight mt-0.5">{b.sub}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Category Row */}
                <div className="px-3 py-2 bg-white border-t border-slate-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <p className="text-[10px] font-bold text-[#172033]">ক্যাটাগরি অনুযায়ী কিনুন</p>
                      <p className="text-[7.5px] text-slate-400">পছন্দের ক্যাটাগরি থেকে সহজে খুঁজে নিন</p>
                    </div>
                    <span className="px-1.5 py-0.5 border border-slate-200 rounded text-[7.5px] font-semibold text-slate-600">
                      সব দেখুন →
                    </span>
                  </div>
                  {previewCategories.length > 0 && (
                    <div className="flex gap-1.5 overflow-hidden">
                      {previewCategories.map((cat) => (
                        <span
                          key={cat}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[8px] font-semibold text-slate-700 truncate"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mobile Bottom Navigation */}
                <div className="bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-4 text-center text-[8px]">
                  <div style={{ color: themeColor }} className="flex flex-col items-center gap-0.5 font-bold">
                    <Home className="w-3 h-3" />
                    <span>হোম</span>
                  </div>
                  <div className="flex flex-col items-center gap-0.5 text-slate-500">
                    <LayoutGrid className="w-3 h-3" />
                    <span>ক্যাটাগরি</span>
                  </div>
                  <div className="flex flex-col items-center gap-0.5 text-slate-500">
                    <PackageSearch className="w-3 h-3" />
                    <span>পার্সেল কোথায়</span>
                  </div>
                  <div className="flex flex-col items-center gap-0.5 text-slate-500">
                    <User className="w-3 h-3" />
                    <span>আমার অর্ডার</span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                যা বদলাবেন সাথে সাথে এখানে দেখাবে। নতুন ছবি দেখাবে সেভ করার পরে। ক্রেতারা দেখবেন সেভ করার পরে
              </p>
            </div>

            {/* Google Search Snippet Preview */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2">
              <p className="text-xs font-bold text-[#172033]">গুগলে যেমন দেখাবে</p>
              <div className="p-3 bg-slate-50 rounded-xl space-y-0.5">
                <p className="text-[11px] text-slate-500 font-mono-num truncate">{shopUrl}</p>
                <p className="text-sm font-semibold text-blue-700 truncate">
                  {seoTitle || activeStore.name}
                </p>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {seoDescription || tagline || 'সেরা মানের পণ্য অর্ডার করুন ক্যাশ অন ডেলিভারিতে।'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: PAGES CRUD */}
      {shopTab === 'pages' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#07865F]" /> অনলাইন দোকানের পেজসমূহ
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInitDefaultPages}
                className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold hover:bg-slate-50"
              >
                ডিফল্ট পেজ যুক্ত করুন
              </button>
              <button
                type="button"
                onClick={() => openPageModal()}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-[#07865F] text-white font-semibold rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" /> নতুন পেজ
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E5E7EB]">
            {storePages.length === 0 ? (
              <p className="py-8 text-center text-slate-400">
                এখনো কোনো কাস্টম পেজ যুক্ত করা হয়নি। "ডিফল্ট পেজ যুক্ত করুন" বা "নতুন পেজ" চাপুন।
              </p>
            ) : (
              storePages.map((pg) => (
                <div key={pg.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#172033]">{pg.title}</p>
                    <p className="text-slate-400 font-mono-num">/shop/{activeStore.slug}?page={pg.slug}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc(doc(db, 'stores', activeStore.id, 'store_pages', pg.id), {
                          active: !pg.active,
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className={`px-2.5 py-1 rounded font-semibold ${
                        pg.active ? 'bg-emerald-50 text-[#07865F]' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {pg.active ? 'পাবলিশড' : 'ড্রাফট'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openPageModal(pg)}
                      className="p-1.5 border border-[#E5E7EB] rounded hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: 'পেজ মুছে ফেলবেন?',
                          message: `"${pg.title}" পেজটি ডিলিট করবেন?`,
                          confirmLabel: 'ডিলিট',
                          danger: true,
                        });
                        if (ok) await deleteDoc(doc(db, 'stores', activeStore.id, 'store_pages', pg.id));
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: LANDING PAGE BUILDER */}
      {shopTab === 'landing' && !builderLp && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#07865F]" /> সিঙ্গেল-প্রোডাক্ট ল্যান্ডিং পেজ ({landingPages.length})
            </h3>
            <button
              type="button"
              onClick={() => setNewLpModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              <Plus className="w-4 h-4" /> নতুন ল্যান্ডিং পেজ
            </button>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB] text-xs">
            {landingPages.length === 0 ? (
              <p className="py-10 text-center text-slate-400">এখনো কোনো ল্যান্ডিং পেজ তৈরি করা হয়নি</p>
            ) : (
              landingPages.map((lp) => (
                <div key={lp.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-[#172033]">{lp.title}</p>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          lp.status === 'published'
                            ? 'bg-emerald-50 text-[#07865F]'
                            : lp.status === 'inactive'
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {lp.status === 'published' ? 'পাবলিশড' : lp.status === 'inactive' ? 'বন্ধ' : 'ড্রাফট'}
                      </span>
                    </div>
                    <p className="text-slate-400 font-mono-num mt-0.5">
                      /shop/{activeStore.slug}?offer={lp.slug} · ব্লক: {lp.blocks?.length || 0}টি
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBuilderLp(lp)}
                      className="px-3 py-1.5 bg-[#07865F] text-white font-semibold rounded-lg"
                    >
                      বিল্ডার খুলুন
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'stores', activeStore.id, 'landing_pages', lp.id))}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* LANDING PAGE VISUAL BUILDER */}
      {shopTab === 'landing' && builderLp && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setBuilderLp(null)}
                className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-semibold"
              >
                ← তালিকায় ফিরুন
              </button>
              <input
                value={builderLp.title}
                onChange={(e) => setBuilderLp({ ...builderLp, title: e.target.value })}
                className="px-3 py-1.5 border border-[#E5E7EB] rounded-lg text-xs font-bold"
              />
              <select
                value={builderLp.status}
                onChange={(e) => setBuilderLp({ ...builderLp, status: e.target.value as LandingPageRecord['status'] })}
                className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg text-xs bg-white font-semibold"
              >
                <option value="draft">ড্রাফট (Draft)</option>
                <option value="published">পাবলিশড (Published)</option>
                <option value="inactive">বন্ধ (Inactive)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setBuilderViewport('phone')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold ${
                    builderViewport === 'phone' ? 'bg-white text-[#07865F]' : 'text-slate-500'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> মোবাইল
                </button>
                <button
                  type="button"
                  onClick={() => setBuilderViewport('desktop')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold ${
                    builderViewport === 'desktop' ? 'bg-white text-[#07865F]' : 'text-slate-500'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> কম্পিউটার
                </button>
              </div>
              <button
                type="button"
                onClick={handleSaveBuilder}
                className="px-4 py-2 bg-[#07865F] text-white text-xs font-bold rounded-lg"
              >
                সেভ করুন
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-3 text-xs">
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
                <p className="font-bold">নতুন সেকশন/ব্লক যোগ করুন</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['hero', '+ হিরো'],
                      ['features', '+ বৈশিষ্ট্য'],
                      ['reviews', '+ রিভিউ'],
                      ['countdown', '+ কাউন্টডাউন'],
                      ['order_form', '+ অর্ডার ফর্ম'],
                    ] as const
                  ).map(([t, lbl]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleAddBlock(t)}
                      className="px-2.5 py-1.5 bg-emerald-50 text-[#07865F] font-semibold rounded-lg"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {(builderLp.blocks || []).map((blk, idx) => (
                <div key={blk.id} className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 bg-slate-100 rounded font-bold uppercase text-[10px]">
                      {blk.type}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveBlock(idx, -1)}
                        className="p-1 border border-[#E5E7EB] rounded"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveBlock(idx, 1)}
                        className="p-1 border border-[#E5E7EB] rounded"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBuilderLp({
                            ...builderLp,
                            blocks: builderLp.blocks.filter((b) => b.id !== blk.id),
                          })
                        }
                        className="p-1 text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    value={blk.heading}
                    onChange={(e) =>
                      setBuilderLp({
                        ...builderLp,
                        blocks: builderLp.blocks.map((b) => (b.id === blk.id ? { ...b, heading: e.target.value } : b)),
                      })
                    }
                    className="w-full px-3 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold"
                  />
                  <input
                    value={blk.subheading || ''}
                    onChange={(e) =>
                      setBuilderLp({
                        ...builderLp,
                        blocks: builderLp.blocks.map((b) =>
                          b.id === blk.id ? { ...b, subheading: e.target.value } : b
                        ),
                      })
                    }
                    placeholder="উপ-শিরোনাম"
                    className="w-full px-3 py-1.5 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 bg-slate-100 border border-[#E5E7EB] rounded-xl p-5 flex justify-center">
              <div
                className={`bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-lg transition-all ${
                  builderViewport === 'phone' ? 'w-[340px]' : 'w-full'
                }`}
              >
                {(builderLp.blocks || []).map((blk) => (
                  <div key={blk.id} className="p-5 border-b border-slate-100 last:border-0">
                    {blk.type === 'hero' && (
                      <div className="text-center space-y-2 py-4 bg-emerald-50/50 rounded-xl px-4">
                        <h4 className="text-lg font-bold text-[#172033]">{blk.heading}</h4>
                        <p className="text-xs text-slate-600">{blk.subheading}</p>
                        <span className="inline-block px-4 py-2 bg-[#07865F] text-white text-xs font-bold rounded-lg">
                          এখনই অর্ডার করুন
                        </span>
                      </div>
                    )}
                    {blk.type === 'countdown' && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                        <p className="text-xs font-bold text-amber-800">{blk.heading}</p>
                        <p className="font-mono-num text-base font-bold text-red-600 mt-1">02 : 45 : 19</p>
                      </div>
                    )}
                    {blk.type === 'features' && (
                      <div className="space-y-2">
                        <h5 className="text-sm font-bold text-[#172033]">{blk.heading}</h5>
                        <ul className="space-y-1 text-xs text-slate-600">
                          {(blk.items || ['মানসম্মত পণ্য', 'দ্রুত ডেলিভারি']).map((it, i) => (
                            <li key={i}>✓ {it}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {blk.type === 'reviews' && (
                      <div className="space-y-2">
                        <h5 className="text-sm font-bold text-[#172033]">{blk.heading}</h5>
                        <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600">
                          ★★★★★ "খুবই ভালো মানের পণ্য পেয়েছি, ডেলিভারিও দ্রুত ছিল।" — তাসনিম, ঢাকা
                        </div>
                      </div>
                    )}
                    {blk.type === 'order_form' && (
                      <div className="bg-slate-50 border border-[#E5E7EB] rounded-xl p-4 space-y-2 text-xs">
                        <h5 className="font-bold text-sm text-[#172033]">{blk.heading}</h5>
                        <p className="text-slate-500">{blk.subheading}</p>
                        <div className="p-2 bg-white border border-[#E5E7EB] rounded text-slate-400">আপনার নাম *</div>
                        <div className="p-2 bg-white border border-[#E5E7EB] rounded text-slate-400">মোবাইল নম্বর *</div>
                        <div className="p-2 bg-white border border-[#E5E7EB] rounded text-slate-400">সম্পূর্ণ ঠিকানা *</div>
                        <div className="py-2 bg-[#07865F] text-white text-center font-bold rounded-lg">
                          অর্ডার কনফার্ম করুন
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {shopTab === 'checkout' && (
        <form onSubmit={handleSaveCheckout} className="bg-white border border-[#E5E7EB] rounded-xl p-5 max-w-xl space-y-4 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#07865F]" /> চেকআউট ও ডেলিভারি চার্জ সেটিংস
          </h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">ঢাকার ভেতরে (৳)</label>
              <input type="number" value={inDhaka} onChange={(e) => setInDhaka(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">পার্শ্ববর্তী এলাকা (৳)</label>
              <input type="number" value={suburb} onChange={(e) => setSuburb(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">ঢাকার বাইরে (৳)</label>
              <input type="number" value={outDhaka} onChange={(e) => setOutDhaka(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num" />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
            সেভ করুন
          </button>
        </form>
      )}

      {shopTab === 'payments' && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 max-w-2xl space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#07865F]" /> দোকানের পেমেন্টের মাধ্যম
          </h3>
          <div className="divide-y divide-[#E5E7EB]">
            {[
              { name: 'ক্যাশ অন ডেলিভারি (COD)', desc: 'সারা বাংলাদেশে পার্সেল হাতে পেয়ে টাকা পরিশোধ', active: true },
              { name: 'bKash পেমেন্ট', desc: 'অনলাইন চেকআউট ও অগ্রিম পেমেন্টের জন্য', active: true },
              { name: 'Nagad ও SSLCommerz', desc: 'কার্ড ও মোবাইল ব্যাংকিং গেটওয়ে', active: true },
            ].map((pm) => (
              <div key={pm.name} className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-[#172033]">{pm.name}</p>
                  <p className="text-slate-500">{pm.desc}</p>
                </div>
                <span className="px-2.5 py-1 bg-emerald-50 text-[#07865F] rounded font-semibold">সক্রিয়</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add/Edit Store Page Modal */}
      {pageModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">{editingPage ? 'পেজ এডিট করুন' : 'নতুন পেজ তৈরি করুন'}</h3>
              <button type="button" onClick={() => setPageModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSavePage} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">পেজের শিরোনাম *</label>
                <input
                  required
                  value={pgTitle}
                  onChange={(e) => setPgTitle(e.target.value)}
                  placeholder="যেমন: ডেলিভারি ও চার্জ নীতিমালা"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Slug (URL)</label>
                <input
                  value={pgSlug}
                  onChange={(e) => setPgSlug(e.target.value)}
                  placeholder="delivery-policy"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">পেজের বিস্তারিত লেখা</label>
                <textarea
                  rows={5}
                  value={pgContent}
                  onChange={(e) => setPgContent(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPageModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Landing Page Modal */}
      {newLpModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-sm font-bold">নতুন ল্যান্ডিং পেজ তৈরি করুন</h3>
              <button type="button" onClick={() => setNewLpModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateLandingPage} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">পেজের শিরোনাম *</label>
                <input
                  required
                  value={newLpTitle}
                  onChange={(e) => setNewLpTitle(e.target.value)}
                  placeholder="যেমন: ঈদ স্পেশাল পাঞ্জাবি অফার"
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">প্রোডাক্ট নির্বাচন (ঐচ্ছিক)</label>
                <select
                  value={newLpProductId}
                  onChange={(e) => setNewLpProductId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  <option value="">প্রোডাক্ট বেছে নিন</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({formatBDT(p.sellingPrice)})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setNewLpModalOpen(false)} className="px-4 py-2 border border-[#E5E7EB] rounded-lg">
                  বাতিল
                </button>
                <button type="submit" className="px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg">
                  তৈরি করে বিল্ডার খুলুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const MarketingPage: React.FC = () => {
  const { activeStore, currentMember, user, refreshStores } = useAuth();
  const isOwner = Boolean((activeStore && user?.uid && activeStore.ownerUid === user.uid) || currentMember?.role === 'owner');
  const { campaigns } = useStoreData();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrder, setMinOrder] = useState('500');

  const [fbPixel, setFbPixel] = useState(activeStore?.fbPixelId || '');
  const [gaId, setGaId] = useState(activeStore?.gaMeasurementId || '');

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !title.trim() || !code.trim()) {
      showToast('অফারের নাম ও কুপন কোড দিন।', 'error');
      return;
    }
    const id = createSafeId('cmp');
    await setDoc(doc(db, 'stores', activeStore.id, 'campaigns', id), {
      id,
      storeId: activeStore.id,
      kind: 'coupon',
      title: title.trim(),
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: Number(discountValue) || 0,
      minOrderAmount: Number(minOrder) || 0,
      usageCount: 0,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setTitle('');
    setCode('');
    showToast('কুপন কোড তৈরি হয়েছে!', 'success');
  };

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    if (!isOwner) {
      showToast('শুধুমাত্র দোকানের মালিক ট্র্যাকিং আইডি পরিবর্তন করতে পারবেন।', 'error');
      return;
    }
    await updateDoc(doc(db, 'stores', activeStore.id), {
      fbPixelId: fbPixel.trim(),
      gaMeasurementId: gaId.trim(),
      updatedAt: serverTimestamp(),
    });
    await refreshStores();
    showToast('ট্র্যাকিং আইডি সেভ হয়েছে।', 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#172033]">মার্কেটিং, কুপন ও ট্র্যাকিং পিক্সেল</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ডিসকাউন্ট কুপন তৈরি করুন এবং Facebook Pixel ও Google Analytics 4 যুক্ত করুন
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={handleAddCoupon} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#07865F]" /> নতুন কুপন কোড তৈরি করুন
          </h3>
          <div>
            <label className="block font-semibold mb-1">ক্যাম্পেইনের নাম *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: ঈদ স্পেশাল ছাড়"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">কুপন কোড *</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="EID10"
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num uppercase"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">ছাড়ের ধরন</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="percent">শতাংশ (%)</option>
                <option value="fixed">নির্দিষ্ট টাকা (৳)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">ছাড়ের পরিমাণ</label>
              <input
                type="number"
                min="1"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">সর্বনিম্ন অর্ডার (৳)</label>
              <input
                type="number"
                min="0"
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#07865F] text-white font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> কুপন চালু করুন
          </button>
        </form>

        <form onSubmit={handleSaveTracking} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3 text-xs h-fit">
          <h3 className="text-sm font-bold">Facebook Pixel ও Google Analytics</h3>
          <div>
            <label className="block font-semibold mb-1">Facebook Pixel ID</label>
            <input
              value={fbPixel}
              onChange={(e) => setFbPixel(e.target.value)}
              placeholder="যেমন: 123456789012345"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Google Analytics (GA4 Measurement ID)</label>
            <input
              value={gaId}
              onChange={(e) => setGaId(e.target.value)}
              placeholder="G-XXXXXXXXXX"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={!isOwner}
            className="px-4 py-2 bg-[#172033] text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {isOwner ? 'ট্র্যাকিং সেভ করুন' : 'শুধুমাত্র মালিক সেভ করতে পারবেন'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5E7EB]">
          <h3 className="text-sm font-bold">সক্রিয় কুপন ও ক্যাম্পেইন ({campaigns.length})</h3>
        </div>
        <div className="divide-y divide-[#E5E7EB] text-xs">
          {campaigns.length === 0 ? (
            <p className="py-10 text-center text-slate-400">এখনো কোনো কুপন তৈরি করা হয়নি</p>
          ) : (
            campaigns.map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#172033]">
                    {c.title}{' '}
                    <span className="ml-2 px-2 py-0.5 bg-emerald-50 text-[#07865F] font-mono-num rounded">
                      {c.code}
                    </span>
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    ছাড়: {c.discountValue}
                    {c.discountType === 'percent' ? '%' : '৳'} · সর্বনিম্ন অর্ডার {formatBDT(c.minOrderAmount || 0)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      activeStore &&
                      updateDoc(doc(db, 'stores', activeStore.id, 'campaigns', c.id), {
                        active: !c.active,
                        updatedAt: serverTimestamp(),
                      })
                    }
                    className={`px-2.5 py-1 rounded font-semibold ${
                      c.active ? 'bg-emerald-50 text-[#07865F]' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {c.active ? 'চালু' : 'বন্ধ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => activeStore && deleteDoc(doc(db, 'stores', activeStore.id, 'campaigns', c.id))}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
