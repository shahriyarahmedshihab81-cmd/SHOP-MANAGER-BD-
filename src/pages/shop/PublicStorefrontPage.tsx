import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  X,
  Store,
  Search,
  Truck,
  RotateCcw,
  FileCheck2,
  Banknote,
  Phone,
  Tag,
  ArrowRight,
  ArrowDown,
  ChevronRight,
  Copy,
  PackageSearch,
  User,
  Home,
  LayoutGrid,
  ArrowLeft,
  Image as ImageIcon,
  MapPin,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  BD_DISTRICTS,
  createSafeId,
  formatBDT,
  isValidBDPhone,
  normalizeBDPhone,
} from '../../lib/formatters';
import { syncAllPublicProducts, syncPublicStoreDoc } from '../../lib/storeSync';
import { OrderItem, Product } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

interface PublicStoreInfo {
  storeId: string;
  slug: string;
  ownerUid?: string;
  name: string;
  phone?: string;
  tagline?: string;
  themeColor?: string;
  themePreset?: string;
  fontFamily?: string;
  heroLayout?: 'banner' | 'split' | 'minimal';
  logoUrl?: string;
  faviconUrl?: string;
  announcementEnabled?: boolean;
  announcementText?: string;
  seoTitle?: string;
  deliveryInsideDhaka?: number;
  deliverySuburbs?: number;
  deliveryOutsideDhaka?: number;
  storefrontEnabled?: boolean;
}

interface PublicProduct {
  id: string;
  storeId: string;
  name: string;
  sku?: string;
  category?: string;
  description?: string;
  imageUrl?: string;
  sellingPrice: number;
  stockQty: number;
}

interface SavedShopOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  address: string;
  district: string;
  deliveryZone: string;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  status: string;
  createdAtIso: string;
}

type DeliveryZoneKey = 'inside_dhaka' | 'suburbs' | 'outside_dhaka';

const POLICY_COPY: Record<
  'about' | 'privacy' | 'return' | 'terms',
  { title: string; body: string }
> = {
  about: {
    title: 'আমাদের সম্পর্কে',
    body: 'আমরা সারা বাংলাদেশে নির্ভরযোগ্যতা ও দ্রুত হোম ডেলিভারির মাধ্যমে মানসম্মত পণ্য পৌঁছে দিচ্ছি। প্রতিটি পণ্য কোয়ালিটি চেক করে প্যাকেজিং করা হয়।',
  },
  privacy: {
    title: 'গোপনীয়তা নীতি',
    body: 'অর্ডার প্রসেস ও কুরিয়ার ডেলিভারির জন্য আপনার নাম, মোবাইল নম্বর এবং ঠিকানা ব্যবহার করা হয়। আপনার ব্যক্তিগত তথ্য তৃতীয় পক্ষের সাথে শেয়ার করা হয় না।',
  },
  return: {
    title: 'ফেরত নীতি (রিটার্ন পলিসি)',
    body: 'ডেলিভারি ম্যানের সামনে প্রোডাক্ট চেক করে রিসিভ করার সুযোগ রয়েছে। কোনো সমস্যা বা ভুল পণ্য পেলে ৩ দিনের মধ্যে সহজ রিটার্ন বা এক্সচেঞ্জ সুবিধা পাবেন।',
  },
  terms: {
    title: 'শর্তাবলী',
    body: 'সঠিক মোবাইল নম্বর ও সম্পূর্ণ ঠিকানা দিয়ে অর্ডার সাবমিট করুন। অর্ডার কনফার্মের পর ঢাকায় ১-২ দিন এবং ঢাকার বাইরে ২-৪ কর্মদিবসে ডেলিভারি সম্পন্ন হয়।',
  },
};

export const PublicStorefrontPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { user, stores, activeStore } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [storeInfo, setStoreInfo] = useState<PublicStoreInfo | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);

  // Cart & Modals
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [parcelTrackOpen, setParcelTrackOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<keyof typeof POLICY_COPY | null>(null);

  // Track order lookup
  const [trackQuery, setTrackQuery] = useState('');
  const [localOrders, setLocalOrders] = useState<SavedShopOrder[]>([]);

  // Inline Quick Order Form (for Product Detail view)
  const [inlineQty, setInlineQty] = useState(1);
  const [qName, setQName] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qZone, setQZone] = useState<DeliveryZoneKey>('inside_dhaka');
  const [qDistrict, setQDistrict] = useState('ঢাকা');
  const [qAddress, setQAddress] = useState('');
  const [submittingInline, setSubmittingInline] = useState(false);

  // Cart Drawer Checkout fields
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cZone, setCZone] = useState<DeliveryZoneKey>('inside_dhaka');
  const [cDistrict, setCDistrict] = useState('ঢাকা');
  const [cAddress, setCAddress] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [submittingCart, setSubmittingCart] = useState(false);

  // Confirmation View State
  const [confirmedOrder, setConfirmedOrder] = useState<SavedShopOrder | null>(null);

  const productsSectionRef = useRef<HTMLDivElement>(null);
  const quickOrderRef = useRef<HTMLDivElement>(null);

  const ownerStore = useMemo(() => {
    if (!slug) return null;
    if (activeStore?.slug === slug) return activeStore;
    return stores.find((s) => s.slug === slug) || null;
  }, [slug, activeStore, stores]);

  useEffect(() => {
    if (!slug) return;
    try {
      const raw = localStorage.getItem(`my_shop_orders_${slug}`);
      if (raw) {
        setLocalOrders(JSON.parse(raw) as SavedShopOrder[]);
      }
    } catch {
      // ignore
    }
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'public_stores', slug));
        let info: PublicStoreInfo | null = snap.exists() ? (snap.data() as PublicStoreInfo) : null;
        let prods: PublicProduct[] = [];

        if (info) {
          const prodSnap = await getDocs(
            query(collection(db, 'public_stores', slug, 'products'), limit(100))
          );
          prods = prodSnap.docs.map((d) => d.data() as PublicProduct);
        }

        // If owner visits before publishing or if public projection hasn't synced yet, auto-hydrate & sync
        if (ownerStore && (!info || prods.length === 0)) {
          if (!info) {
            info = {
              storeId: ownerStore.id,
              slug: ownerStore.slug,
              ownerUid: ownerStore.ownerUid,
              name: ownerStore.name,
              phone: ownerStore.phone,
              tagline: ownerStore.storefrontTagline,
              themeColor: ownerStore.storefrontTheme || '#1E3A8A',
              themePreset: ownerStore.storefrontThemePreset || 'gadget',
              fontFamily: ownerStore.storefrontFont || 'Noto Sans Bengali',
              heroLayout: ownerStore.storefrontHeroLayout || 'banner',
              logoUrl: ownerStore.logoUrl,
              faviconUrl: ownerStore.faviconUrl,
              announcementEnabled: ownerStore.announcementEnabled,
              announcementText: ownerStore.announcementText,
              seoTitle: ownerStore.seoTitle || ownerStore.name,
              deliveryInsideDhaka: ownerStore.deliveryInsideDhaka ?? 60,
              deliverySuburbs: ownerStore.deliverySuburbs ?? 100,
              deliveryOutsideDhaka: ownerStore.deliveryOutsideDhaka ?? 120,
              storefrontEnabled: ownerStore.storefrontEnabled ?? true,
            };
            syncPublicStoreDoc(ownerStore).catch(() => {});
          }
          if (prods.length === 0) {
            const ownerProdsSnap = await getDocs(
              query(collection(db, 'stores', ownerStore.id, 'products'), limit(100))
            );
            const fullProds = ownerProdsSnap.docs.map((d) => d.data() as Product);
            if (fullProds.length > 0) {
              prods = fullProds.map((p) => ({
                id: p.id,
                storeId: p.storeId,
                name: p.name,
                sku: p.sku,
                category: p.category,
                description: p.description,
                imageUrl: p.imageUrl,
                sellingPrice: p.sellingPrice,
                stockQty: p.stockQty,
              }));
              syncAllPublicProducts(ownerStore, fullProds).catch(() => {});
            }
          }
        }

        if (mounted) {
          setStoreInfo(info);
          setProducts(prods);
          if (info?.seoTitle || info?.name) {
            document.title = info.seoTitle || info.name;
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [slug, ownerStore]);

  // Dynamic favicon updater
  useEffect(() => {
    if (!storeInfo?.faviconUrl) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    const prevHref = link?.href;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = storeInfo.faviconUrl;
    return () => {
      if (link && prevHref) link.href = prevHref;
    };
  }, [storeInfo?.faviconUrl]);

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; count: number; imageUrl?: string }>();
    for (const p of products) {
      const cat = (p.category || 'পণ্য').trim();
      const ex = map.get(cat);
      if (ex) {
        ex.count += 1;
        if (!ex.imageUrl && p.imageUrl) ex.imageUrl = p.imageUrl;
      } else {
        map.set(cat, { name: cat, count: 1, imageUrl: p.imageUrl });
      }
    }
    return Array.from(map.values());
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat =
        selectedCategory === 'all' ||
        (p.category || 'পণ্য').trim().toLowerCase() === selectedCategory.toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, search, selectedCategory]);

  const getChargeForZone = (zone: DeliveryZoneKey) => {
    if (!storeInfo) return 60;
    if (zone === 'inside_dhaka') return storeInfo.deliveryInsideDhaka ?? 60;
    if (zone === 'suburbs') return storeInfo.deliverySuburbs ?? 100;
    return storeInfo.deliveryOutsideDhaka ?? 120;
  };

  const handleZoneChange = (zone: DeliveryZoneKey, isInline: boolean) => {
    if (isInline) {
      setQZone(zone);
      if (zone === 'inside_dhaka') setQDistrict('ঢাকা');
      else if (zone === 'suburbs') setQDistrict('গাজীপুর');
      else if (qDistrict === 'ঢাকা') setQDistrict('চট্টগ্রাম');
    } else {
      setCZone(zone);
      if (zone === 'inside_dhaka') setCDistrict('ঢাকা');
      else if (zone === 'suburbs') setCDistrict('গাজীপুর');
      else if (cDistrict === 'ঢাকা') setCDistrict('চট্টগ্রাম');
    }
  };

  const cartSubtotal = useMemo(() => cart.reduce((s, i) => s + i.total, 0), [cart]);
  const cartDelivery = getChargeForZone(cZone);
  const cartTotal = cartSubtotal + (cart.length > 0 ? cartDelivery : 0);

  const inlineDelivery = getChargeForZone(qZone);
  const inlineSubtotal = selectedProduct ? selectedProduct.sellingPrice * inlineQty : 0;
  const inlineTotal = inlineSubtotal + inlineDelivery;

  const saveOrderLocally = (order: SavedShopOrder) => {
    if (!slug) return;
    setLocalOrders((prev) => {
      const next = [order, ...prev].slice(0, 20);
      try {
        localStorage.setItem(`my_shop_orders_${slug}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const submitPublicOrder = async (params: {
    customerName: string;
    customerPhone: string;
    district: string;
    deliveryZone: DeliveryZoneKey;
    address: string;
    items: OrderItem[];
    subtotal: number;
    deliveryCharge: number;
    totalAmount: number;
    notes?: string;
  }) => {
    if (!slug || !storeInfo) throw new Error('দোকানের তথ্য পাওয়া যায়নি');
    const orderId = createSafeId('webord');
    const orderNumber = `#ORD-${Date.now().toString().slice(-5)}`;
    const zoneLabel =
      params.deliveryZone === 'inside_dhaka'
        ? 'ঢাকার ভেতরে'
        : params.deliveryZone === 'suburbs'
          ? 'ঢাকার পার্শ্ববর্তী'
          : 'ঢাকার বাইরে';

    await setDoc(doc(db, 'public_stores', slug, 'orders', orderId), {
      id: orderId,
      storeId: storeInfo.storeId,
      orderNumber,
      customerName: params.customerName.trim(),
      customerPhone: normalizeBDPhone(params.customerPhone),
      address: params.address.trim(),
      district: params.district,
      deliveryZone: zoneLabel,
      totalAmount: params.totalAmount,
      deliveryCharge: params.deliveryCharge,
      paymentMethod: 'cod',
      status: 'Pending',
      items: params.items,
      notes: params.notes?.trim() || '',
      createdAt: serverTimestamp(),
    });

    const saved: SavedShopOrder = {
      id: orderId,
      orderNumber,
      customerName: params.customerName.trim(),
      customerPhone: normalizeBDPhone(params.customerPhone),
      address: params.address.trim(),
      district: params.district,
      deliveryZone: zoneLabel,
      items: params.items,
      subtotal: params.subtotal,
      deliveryCharge: params.deliveryCharge,
      totalAmount: params.totalAmount,
      status: 'Pending',
      createdAtIso: new Date().toISOString(),
    };
    saveOrderLocally(saved);
    return saved;
  };

  const addToCart = (p: PublicProduct, qty = 1) => {
    if (p.stockQty <= 0) {
      showToast('দুঃখিত, এই প্রোডাক্টটির স্টক শেষ।', 'error');
      return;
    }
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === p.id);
      if (ex) {
        const nextQty = ex.quantity + qty;
        return prev.map((i) =>
          i.productId === p.id ? { ...i, quantity: nextQty, total: nextQty * i.unitPrice } : i
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku || '',
          quantity: qty,
          unitPrice: p.sellingPrice,
          total: p.sellingPrice * qty,
        },
      ];
    });
    showToast('কার্টে যোগ হয়েছে', 'success');
  };

  const handleOpenProduct = (p: PublicProduct, scrollToForm = false) => {
    setConfirmedOrder(null);
    setSelectedProduct(p);
    setInlineQty(1);
    setTimeout(() => {
      if (scrollToForm && quickOrderRef.current) {
        quickOrderRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  };

  const handleInlineOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!qName.trim() || !isValidBDPhone(qPhone) || qAddress.trim().length < 3) {
      showToast('আপনার নাম, সঠিক মোবাইল নম্বর (01XXXXXXXXX) ও ঠিকানা দিন।', 'error');
      return;
    }
    setSubmittingInline(true);
    try {
      const order = await submitPublicOrder({
        customerName: qName,
        customerPhone: qPhone,
        district: qDistrict,
        deliveryZone: qZone,
        address: qAddress,
        items: [
          {
            productId: selectedProduct.id,
            name: selectedProduct.name,
            sku: selectedProduct.sku || '',
            quantity: inlineQty,
            unitPrice: selectedProduct.sellingPrice,
            total: inlineSubtotal,
          },
        ],
        subtotal: inlineSubtotal,
        deliveryCharge: inlineDelivery,
        totalAmount: inlineTotal,
      });
      setConfirmedOrder(order);
      setSelectedProduct(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      showToast('অর্ডার সাবমিট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setSubmittingInline(false);
    }
  };

  const handleCartOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!cName.trim() || !isValidBDPhone(cPhone) || cAddress.trim().length < 3) {
      showToast('আপনার নাম, সঠিক মোবাইল নম্বর (01XXXXXXXXX) ও ঠিকানা দিন।', 'error');
      return;
    }
    setSubmittingCart(true);
    try {
      const order = await submitPublicOrder({
        customerName: cName,
        customerPhone: cPhone,
        district: cDistrict,
        deliveryZone: cZone,
        address: cAddress,
        items: cart,
        subtotal: cartSubtotal,
        deliveryCharge: cartDelivery,
        totalAmount: cartTotal,
        notes: cNotes,
      });
      setCart([]);
      setCartOpen(false);
      setConfirmedOrder(order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      showToast('অর্ডার সাবমিট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setSubmittingCart(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        অনলাইন শপ লোড হচ্ছে...
      </div>
    );
  }

  if (!storeInfo || storeInfo.storefrontEnabled === false) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
        <Store className="w-12 h-12 text-slate-300 mb-3" />
        <h1 className="text-xl font-bold text-[#172033]">এই অনলাইন শপটি পাওয়া যায়নি বা বন্ধ আছে</h1>
        <p className="text-xs text-slate-500 mt-1">দোকানের লিংকটি যাচাই করুন অথবা ড্যাশবোর্ড থেকে শপ চালু করুন।</p>
        <div className="mt-4 flex items-center gap-2">
          {user && (
            <Link
              to="/dashboard/online-shop"
              className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg"
            >
              ড্যাশবোর্ডে ফিরুন
            </Link>
          )}
          <Link to="/" className="px-4 py-2 border border-[#E5E7EB] bg-white text-xs font-semibold rounded-lg">
            হোমে যান
          </Link>
        </div>
      </div>
    );
  }

  const theme = storeInfo.themeColor || '#1E3A8A';
  const isMerchantOwner = Boolean(
    user && (storeInfo.ownerUid === user.uid || ownerStore?.slug === slug)
  );
  const trackedMatch = trackQuery.trim()
    ? localOrders.find(
        (o) =>
          o.orderNumber.toLowerCase().includes(trackQuery.trim().toLowerCase()) ||
          o.id.toLowerCase().includes(trackQuery.trim().toLowerCase()) ||
          o.customerPhone.includes(trackQuery.trim())
      )
    : null;

  return (
    <div
      style={{ fontFamily: storeInfo.fontFamily || undefined }}
      className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#172033] pb-16 md:pb-0"
    >
      {/* Merchant Preview Bar */}
      {isMerchantOwner && (
        <div className="bg-[#0F172A] text-white text-xs px-4 py-2">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-[#07865F] rounded text-[10px] font-bold">লাইভ প্রিভিউ</span>
              <span className="text-slate-300">
                আপনি <span className="font-bold text-white">{storeInfo.name}</span> অনলাইন শপটি দেখছেন
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(window.location.href);
                  showToast('শপ লিংক কপি হয়েছে!', 'success');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded font-semibold"
              >
                <Copy className="w-3 h-3" /> কপি লিংক
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard/online-shop')}
                className="inline-flex items-center gap-1 px-3 py-1 bg-[#07865F] hover:bg-[#066f4e] rounded font-semibold"
              >
                <ArrowLeft className="w-3 h-3" /> ড্যাশবোর্ডে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional Announcement Bar */}
      {storeInfo.announcementEnabled && storeInfo.announcementText && (
        <div style={{ backgroundColor: theme }} className="text-white text-xs text-center py-1.5 px-4 font-medium">
          {storeInfo.announcementText}
        </div>
      )}

      {/* Sticky White Main Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Logo / Store Name */}
          <button
            type="button"
            onClick={() => {
              setSelectedProduct(null);
              setConfirmedOrder(null);
              setSelectedCategory('all');
              setSearch('');
              setSearchInput('');
            }}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            {storeInfo.logoUrl ? (
              <img src={storeInfo.logoUrl} alt={storeInfo.name} className="h-9 max-w-[140px] object-contain" />
            ) : (
              <span className="text-xl font-bold tracking-tight text-[#172033]">{storeInfo.name}</span>
            )}
          </button>

          {/* Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchInput);
              setSelectedProduct(null);
              setConfirmedOrder(null);
            }}
            className="flex-1 min-w-[200px] max-w-lg flex items-center bg-slate-50 border border-slate-200 rounded-xl overflow-hidden focus-within:border-slate-400"
          >
            <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
            <input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearch(e.target.value);
              }}
              placeholder="প্রোডাক্ট খুঁজুন"
              className="flex-1 px-2.5 py-2 text-xs bg-transparent focus:outline-none"
            />
            <button
              type="submit"
              style={{ backgroundColor: theme }}
              className="px-4 py-2 text-white text-xs font-bold shrink-0"
            >
              খুঁজুন
            </button>
          </form>

          {/* Right Header Actions */}
          <div className="hidden md:flex items-center gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => setParcelTrackOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 rounded-lg font-medium"
            >
              <Truck className="w-4 h-4 text-slate-500" /> পার্সেল কোথায় দেখুন
            </button>
            <button
              type="button"
              onClick={() => setMyOrdersOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 rounded-lg font-medium"
            >
              <User className="w-4 h-4 text-slate-500" /> আমার অর্ডার
            </button>
            {storeInfo.phone && (
              <a
                href={`tel:${storeInfo.phone}`}
                style={{ color: theme, backgroundColor: `${theme}12`, borderColor: `${theme}30` }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg font-mono-num font-bold"
              >
                <Phone className="w-3.5 h-3.5" /> {storeInfo.phone}
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                if (selectedProduct && cart.length === 0) {
                  quickOrderRef.current?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  setCartOpen(true);
                }
              }}
              style={{ backgroundColor: theme }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-white rounded-lg font-bold shadow-sm"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {cart.length > 0 ? `কার্ট (${cart.reduce((s, i) => s + i.quantity, 0)})` : 'অর্ডার করুন'}
            </button>
          </div>
        </div>

        {/* Category Sub-bar */}
        <div className="border-t border-slate-100 bg-white">
          <div className="max-w-6xl mx-auto px-4 h-11 flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-4 text-xs whitespace-nowrap">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSelectedProduct(null);
                  setConfirmedOrder(null);
                }}
                style={selectedCategory === 'all' ? { color: theme } : undefined}
                className={`font-semibold transition-colors ${
                  selectedCategory === 'all' ? 'font-bold' : 'text-slate-600 hover:text-[#172033]'
                }`}
              >
                সব প্রোডাক্ট
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.name);
                    setSelectedProduct(null);
                    setConfirmedOrder(null);
                  }}
                  style={selectedCategory === cat.name ? { color: theme } : undefined}
                  className={`font-medium transition-colors ${
                    selectedCategory === cat.name ? 'font-bold' : 'text-slate-600 hover:text-[#172033]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedProduct(null);
                setConfirmedOrder(null);
                setSelectedCategory('all');
                setTimeout(() => productsSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 bg-[#E11D48] text-white rounded-full text-[11px] font-bold shrink-0"
            >
              <Tag className="w-3 h-3" /> বিশেষ অফার
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-10">
        {/* VIEW 1: ORDER CONFIRMATION VIEW */}
        {confirmedOrder && (
          <div className="max-w-2xl mx-auto py-4 space-y-6">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9 text-[#07865F]" />
              </div>
              <h1 className="text-2xl font-bold text-[#172033]">আপনার অর্ডার হয়েছে</h1>
              <p className="text-xs text-slate-500">
                শীঘ্রই আমাদের প্রতিনিধি আপনার মোবাইল নম্বরে কল করে অর্ডার কনফার্ম করবেন।
              </p>
            </div>

            {/* Order ID Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-slate-400">অর্ডার নম্বর</p>
                <p className="text-lg font-bold font-mono-num text-[#172033]">{confirmedOrder.orderNumber}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {new Date(confirmedOrder.createdAtIso).toLocaleString('bn-BD')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(confirmedOrder.orderNumber);
                  showToast('অর্ডার নম্বর কপি হয়েছে!', 'success');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" /> কপি করুন
              </button>
            </div>

            {/* 4-step Order Tracker */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                {[
                  { label: 'অর্ডার হয়েছে', done: true },
                  { label: 'কনফার্ম', done: false },
                  { label: 'পাঠানো হয়েছে', done: false },
                  { label: 'হাতে পেয়েছেন', done: false },
                ].map((step, i) => (
                  <div key={step.label} className="flex flex-col items-center gap-1.5">
                    <span
                      style={step.done ? { backgroundColor: theme, borderColor: theme } : undefined}
                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold ${
                        step.done ? 'text-white' : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={step.done ? 'font-bold text-[#172033]' : 'text-slate-400'}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Items & Shipping Card */}
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="font-bold text-sm text-[#172033]">অর্ডারের বিবরণ</h3>
                <div className="divide-y divide-slate-100">
                  {confirmedOrder.items.map((it) => (
                    <div key={it.productId} className="py-2 flex justify-between gap-2">
                      <span>
                        {it.name} × <span className="font-mono-num font-bold">{it.quantity}</span>
                      </span>
                      <span className="font-mono-num font-semibold">{formatBDT(it.total)}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <div className="flex justify-between text-slate-500">
                    <span>ডেলিভারি চার্জ ({confirmedOrder.deliveryZone})</span>
                    <span className="font-mono-num">{formatBDT(confirmedOrder.deliveryCharge)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[#172033]">
                    <span>মোট পরিশোধ (COD)</span>
                    <span style={{ color: theme }} className="font-mono-num">
                      {formatBDT(confirmedOrder.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <h3 className="font-bold text-sm text-[#172033] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400" /> যেখানে পাঠানো হবে
                </h3>
                <p className="font-bold text-[#172033]">{confirmedOrder.customerName}</p>
                <p className="font-mono-num text-slate-600">{confirmedOrder.customerPhone}</p>
                <p className="text-slate-600 leading-relaxed">
                  {confirmedOrder.address}, {confirmedOrder.district}
                </p>
              </div>
            </div>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  setSelectedProduct(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{ backgroundColor: theme }}
                className="inline-flex items-center gap-2 px-6 py-3 text-white text-xs font-bold rounded-xl shadow"
              >
                আরও কিনুন <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* VIEW 2: PRODUCT DETAIL + INLINE QUICK ORDER FORM */}
        {!confirmedOrder && selectedProduct && (
          <div className="space-y-10">
            {/* Breadcrumb */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="hover:text-[#172033]"
              >
                হোম
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(selectedProduct.category || 'পণ্য');
                  setSelectedProduct(null);
                }}
                className="hover:text-[#172033]"
              >
                {selectedProduct.category || 'পণ্য'}
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-[#172033] font-semibold">{selectedProduct.name}</span>
            </div>

            {/* Product Detail Top Grid */}
            <div className="grid md:grid-cols-12 gap-8 items-start">
              <div className="md:col-span-6 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden aspect-square flex items-center justify-center">
                {selectedProduct.imageUrl ? (
                  <img
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-12 h-12 text-slate-300" />
                )}
              </div>

              <div className="md:col-span-6 space-y-5">
                <h1 className="text-2xl font-bold text-[#172033]">{selectedProduct.name}</h1>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <p style={{ color: theme }} className="text-3xl font-bold font-mono-num">
                    {formatBDT(selectedProduct.sellingPrice)}
                  </p>
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      selectedProduct.stockQty > 0
                        ? 'bg-emerald-50 text-[#07865F] border border-emerald-200'
                        : 'bg-red-50 text-red-600 border border-red-200'
                    }`}
                  >
                    {selectedProduct.stockQty > 0 ? 'স্টকে আছে' : 'স্টক শেষ'}
                  </span>
                </div>

                {selectedProduct.description && (
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                    {selectedProduct.description}
                  </p>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={selectedProduct.stockQty <= 0}
                    onClick={() =>
                      quickOrderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    style={{ backgroundColor: selectedProduct.stockQty > 0 ? theme : '#94a3b8' }}
                    className="w-full py-3.5 text-white text-sm font-bold rounded-xl shadow flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    এখনই অর্ডার করুন <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedProduct.stockQty <= 0}
                    onClick={() => addToCart(selectedProduct, 1)}
                    className="w-full py-2.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50"
                  >
                    কার্টে যোগ করুন
                  </button>
                </div>

                {/* 3 Guarantee Info Rows */}
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs">
                  <div className="p-3.5 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <Banknote className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="font-bold text-[#172033]">ক্যাশ অন ডেলিভারি</p>
                      <p className="text-slate-500">প্রোডাক্ট হাতে পেয়ে টাকা দিন</p>
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="font-bold text-[#172033]">সারা দেশে ডেলিভারি</p>
                      <p className="text-slate-500">কুরিয়ারে আপনার ঠিকানায় পৌঁছে যাবে</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPolicyModal('return')}
                    className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-50 rounded-b-2xl"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                        <RotateCcw className="w-4 h-4" style={{ color: theme }} />
                      </span>
                      <div>
                        <p className="font-bold text-[#172033]">ফেরত নীতি</p>
                        <p className="text-slate-500">কেনার আগে জেনে নিন</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>

            {/* Centered Inline Quick Order Form */}
            <div ref={quickOrderRef} className="max-w-2xl mx-auto">
              <form
                onSubmit={handleInlineOrderSubmit}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 text-xs"
              >
                <div className="text-center space-y-1">
                  <h2 className="text-lg font-bold text-[#172033]">অর্ডার করতে নিচের ফর্মটি পূরণ করুন</h2>
                  <p className="text-slate-500">কোনো অগ্রিম টাকা লাগবে না, পণ্য হাতে পেয়ে টাকা দিন</p>
                </div>

                {/* Product Quantity Card */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {selectedProduct.imageUrl ? (
                        <img
                          src={selectedProduct.imageUrl}
                          alt={selectedProduct.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-[#172033] truncate">{selectedProduct.name}</p>
                      <p style={{ color: theme }} className="font-mono-num font-bold mt-0.5">
                        {formatBDT(selectedProduct.sellingPrice)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInlineQty((q) => Math.max(1, q - 1))}
                      className="w-7 h-7 bg-white border border-slate-200 rounded-lg flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono-num font-bold w-6 text-center text-sm">{inlineQty}</span>
                    <button
                      type="button"
                      onClick={() => setInlineQty((q) => q + 1)}
                      className="w-7 h-7 bg-white border border-slate-200 rounded-lg flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold mb-1.5 text-[#172033]">আপনার নাম *</label>
                    <input
                      required
                      value={qName}
                      onChange={(e) => setQName(e.target.value)}
                      placeholder="আপনার পুরো নাম লিখুন"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1.5 text-[#172033]">মোবাইল নম্বর *</label>
                    <input
                      required
                      value={qPhone}
                      onChange={(e) => setQPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl font-mono-num"
                    />
                  </div>
                </div>

                {/* Delivery Zone Selection */}
                <div className="space-y-2">
                  <label className="block font-semibold text-[#172033]">ডেলিভারি এলাকা বেছে নিন *</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        ['inside_dhaka', 'ঢাকার ভেতরে', storeInfo.deliveryInsideDhaka ?? 60],
                        ['suburbs', 'ঢাকার পার্শ্ববর্তী', storeInfo.deliverySuburbs ?? 100],
                        ['outside_dhaka', 'ঢাকার বাইরে', storeInfo.deliveryOutsideDhaka ?? 120],
                      ] as const
                    ).map(([zKey, zLbl, zPrice]) => {
                      const active = qZone === zKey;
                      return (
                        <button
                          key={zKey}
                          type="button"
                          onClick={() => handleZoneChange(zKey, true)}
                          style={
                            active
                              ? { borderColor: theme, backgroundColor: `${theme}10`, color: theme }
                              : undefined
                          }
                          className={`p-3 rounded-xl border text-center transition-all ${
                            active ? 'font-bold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <p className="text-[11px]">{zLbl}</p>
                          <p className="font-mono-num text-sm font-bold mt-0.5">{formatBDT(zPrice)}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold mb-1.5 text-[#172033]">জেলা *</label>
                    <select
                      value={qDistrict}
                      onChange={(e) => setQDistrict(e.target.value)}
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white"
                    >
                      {BD_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1.5 text-[#172033]">পুরো ঠিকানা *</label>
                    <input
                      required
                      value={qAddress}
                      onChange={(e) => setQAddress(e.target.value)}
                      placeholder="বাড়ি নম্বর, রোড, এলাকা বা থানার নাম"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                {/* Live Summary */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>প্রোডাক্টের দাম ({inlineQty}টি)</span>
                    <span className="font-mono-num font-semibold">{formatBDT(inlineSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>ডেলিভারি চার্জ</span>
                    <span className="font-mono-num font-semibold">{formatBDT(inlineDelivery)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-200 text-[#172033]">
                    <span>সর্বমোট (ক্যাশ অন ডেলিভারি)</span>
                    <span style={{ color: theme }} className="font-mono-num">
                      {formatBDT(inlineTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingInline || selectedProduct.stockQty <= 0}
                  style={{ backgroundColor: theme }}
                  className="w-full py-3.5 text-white text-sm font-bold rounded-xl shadow disabled:opacity-60"
                >
                  {submittingInline ? 'অর্ডার সম্পন্ন হচ্ছে...' : 'অর্ডার করুন'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* VIEW 3: HOME STOREFRONT */}
        {!confirmedOrder && !selectedProduct && (
          <>
            {/* Hero Banner + Overlapping 4 Trust Badges */}
            {storeInfo.heroLayout !== 'minimal' && !search && selectedCategory === 'all' && (
              <section className="relative">
                <div
                  style={{
                    background: `linear-gradient(135deg, ${theme} 0%, #0B192C 100%)`,
                  }}
                  className="rounded-3xl px-6 pt-14 pb-24 text-center text-white shadow-sm"
                >
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">{storeInfo.name}</h1>
                  <p className="text-xs sm:text-sm text-white/85 max-w-xl mx-auto mt-3 leading-relaxed">
                    {storeInfo.tagline ||
                      'পছন্দের প্রোডাক্টটি সিলেক্ট করুন, বিস্তারিত দেখে ঘরে বসেই অর্ডার করুন। প্রোডাক্ট হাতে পেয়ে টাকা দেবেন।'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      productsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="inline-flex items-center gap-2 mt-7 px-6 py-3 bg-white text-[#172033] rounded-xl text-xs font-bold shadow-md hover:bg-slate-50"
                  >
                    প্রোডাক্ট দেখুন <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Overlapping 4 Trust Cards */}
                <div className="-mt-12 mx-3 sm:mx-8 bg-white border border-slate-200 rounded-2xl shadow-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                  <div className="p-5 flex items-start gap-3">
                    <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <Banknote className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#172033]">ক্যাশ অন ডেলিভারি</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">প্রোডাক্ট হাতে পেয়ে টাকা দিন</p>
                    </div>
                  </div>
                  <div className="p-5 flex items-start gap-3">
                    <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#172033]">সারা দেশে ডেলিভারি</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">কুরিয়ারে আপনার ঠিকানায় পৌঁছে যাবে</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPolicyModal('return')}
                    className="p-5 flex items-start gap-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <RotateCcw className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#172033]">ফেরত নীতি</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">কেনার আগে জেনে নিন</p>
                    </div>
                  </button>
                  <div className="p-5 flex items-start gap-3">
                    <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-4 h-4" style={{ color: theme }} />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#172033]">সহজ অর্ডার</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        শুধু নাম, মোবাইল নম্বর আর ঠিকানা দিলেই অর্ডার হয়ে যায়
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Category Cards */}
            {categories.length > 0 && !search && selectedCategory === 'all' && (
              <section className="space-y-4">
                <div className="flex items-end justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#172033]">ক্যাটাগরি অনুযায়ী কিনুন</h2>
                    <p className="text-xs text-slate-500 mt-0.5">পছন্দের ক্যাটাগরি থেকে সহজে খুঁজে নিন</p>
                    <span
                      style={{ backgroundColor: theme }}
                      className="block w-10 h-0.5 mt-2 rounded-full"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      productsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    সব দেখুন <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                  {categories.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.name);
                        setTimeout(
                          () => productsSectionRef.current?.scrollIntoView({ behavior: 'smooth' }),
                          50
                        );
                      }}
                      className="group text-center space-y-2"
                    >
                      <div className="aspect-square bg-white border border-slate-200 rounded-2xl flex items-center justify-center overflow-hidden group-hover:border-slate-300 shadow-xs">
                        {cat.imageUrl ? (
                          <img
                            src={cat.imageUrl}
                            alt={cat.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <Tag className="w-6 h-6 text-slate-300" />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#172033]">{cat.name}</p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Products Section */}
            <section ref={productsSectionRef} id="shop-products" className="space-y-4">
              <div className="flex items-end justify-between border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#172033]">
                    {search
                      ? `"${search}" এর ফলাফল (${filteredProducts.length})`
                      : selectedCategory !== 'all'
                        ? selectedCategory
                        : 'নতুন এসেছে'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedCategory !== 'all'
                      ? 'এই ক্যাটাগরির সকল প্রোডাক্ট'
                      : 'দোকানে সদ্য যোগ হওয়া প্রোডাক্ট'}
                  </p>
                  <span
                    style={{ backgroundColor: theme }}
                    className="block w-10 h-0.5 mt-2 rounded-full"
                  />
                </div>
                {(selectedCategory !== 'all' || search) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSearch('');
                      setSearchInput('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    সব প্রোডাক্ট দেখুন <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    সব দেখুন <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {filteredProducts.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-400">
                  এই শপে এখনো কোনো প্রোডাক্ট পাওয়া যায়নি
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredProducts.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => handleOpenProduct(p)}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer hover:shadow-md transition-shadow"
                    >
                      <div>
                        <div className="aspect-square bg-slate-100 flex items-center justify-center overflow-hidden">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-8 h-8 text-slate-300" />
                          )}
                        </div>
                        <div className="p-3.5">
                          <h3 className="text-xs sm:text-sm font-bold text-[#172033] line-clamp-2">
                            {p.name}
                          </h3>
                          <p
                            style={{ color: theme }}
                            className="text-sm sm:text-base font-bold font-mono-num mt-2"
                          >
                            {formatBDT(p.sellingPrice)}
                          </p>
                        </div>
                      </div>
                      <div className="px-3.5 pb-3.5">
                        <button
                          type="button"
                          disabled={p.stockQty <= 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProduct(p, true);
                          }}
                          style={{
                            color: p.stockQty > 0 ? theme : '#64748b',
                            backgroundColor: p.stockQty > 0 ? `${theme}10` : '#f1f5f9',
                            borderColor: p.stockQty > 0 ? `${theme}25` : '#e2e8f0',
                          }}
                          className="w-full py-2 border rounded-xl text-xs font-bold hover:opacity-90 disabled:opacity-60"
                        >
                          {p.stockQty > 0 ? 'অর্ডার করুন' : 'স্টক শেষ'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* DARK NAVY FOOTER */}
      <footer className="bg-[#0F172A] text-slate-300 mt-12">
        <div className="max-w-6xl mx-auto px-4 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">{storeInfo.name}</h3>
            {storeInfo.phone && (
              <a
                href={`tel:${storeInfo.phone}`}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4 text-white" />
                  </span>
                  <div>
                    <p className="text-[10px] text-slate-400">যেকোনো প্রয়োজনে কল করুন</p>
                    <p className="text-sm font-bold font-mono-num text-white">{storeInfo.phone}</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </a>
            )}
          </div>

          <div className="space-y-2.5">
            <p className="text-slate-400 font-semibold">ক্যাটাগরি</p>
            <ul className="space-y-2">
              {categories.length === 0 ? (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedProduct(null);
                      setConfirmedOrder(null);
                    }}
                    className="hover:text-white"
                  >
                    সব প্রোডাক্ট
                  </button>
                </li>
              ) : (
                categories.slice(0, 6).map((c) => (
                  <li key={c.name}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(c.name);
                        setSelectedProduct(null);
                        setConfirmedOrder(null);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="hover:text-white"
                    >
                      {c.name}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-slate-400 font-semibold">তথ্য ও সাহায্য</p>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => setParcelTrackOpen(true)} className="hover:text-white">
                  পার্সেল কোথায় দেখুন
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setPolicyModal('about')} className="hover:text-white">
                  আমাদের সম্পর্কে
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setPolicyModal('privacy')} className="hover:text-white">
                  গোপনীয়তা নীতি
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setPolicyModal('return')} className="hover:text-white">
                  ফেরত নীতি
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setPolicyModal('terms')} className="hover:text-white">
                  শর্তাবলী
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-slate-400 font-semibold">টাকা দেওয়ার উপায়</p>
            <div className="inline-block px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-slate-200 font-semibold">
              ক্যাশ অন ডেলিভারি
            </div>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-4 text-[11px] text-slate-400">
            © {new Date().getFullYear()} {storeInfo.name}
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 grid grid-cols-4 py-2 text-center text-[10px]">
        <button
          type="button"
          onClick={() => {
            setSelectedProduct(null);
            setConfirmedOrder(null);
            setSelectedCategory('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{ color: theme }}
          className="flex flex-col items-center gap-0.5 font-bold"
        >
          <Home className="w-4 h-4" />
          <span>হোম</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedProduct(null);
            setConfirmedOrder(null);
            setTimeout(() => productsSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
          }}
          className="flex flex-col items-center gap-0.5 text-slate-600"
        >
          <LayoutGrid className="w-4 h-4" />
          <span>ক্যাটাগরি</span>
        </button>
        <button
          type="button"
          onClick={() => setParcelTrackOpen(true)}
          className="flex flex-col items-center gap-0.5 text-slate-600"
        >
          <PackageSearch className="w-4 h-4" />
          <span>পার্সেল কোথায়</span>
        </button>
        <button
          type="button"
          onClick={() => setMyOrdersOpen(true)}
          className="flex flex-col items-center gap-0.5 text-slate-600"
        >
          <User className="w-4 h-4" />
          <span>আমার অর্ডার</span>
        </button>
      </nav>

      {/* CART & CHECKOUT DRAWER */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full p-5 overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold">আপনার অর্ডার কার্ট</h3>
              <button type="button" onClick={() => setCartOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">কার্টে কোনো প্রোডাক্ট নেই</p>
            ) : (
              <>
                <div className="divide-y divide-slate-200 text-xs">
                  {cart.map((item) => (
                    <div key={item.productId} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{item.name}</p>
                        <p className="font-mono-num text-slate-500">{formatBDT(item.unitPrice)}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((i) =>
                                  i.productId === item.productId
                                    ? { ...i, quantity: i.quantity - 1, total: (i.quantity - 1) * i.unitPrice }
                                    : i
                                )
                                .filter((i) => i.quantity > 0)
                            )
                          }
                          className="p-1 border border-slate-200 rounded"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-num font-bold w-5 text-center">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((i) =>
                                i.productId === item.productId
                                  ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice }
                                  : i
                              )
                            )
                          }
                          className="p-1 border border-slate-200 rounded"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((i) => i.productId !== item.productId))}
                          className="p-1 text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleCartOrderSubmit} className="space-y-3 text-xs pt-2 border-t border-slate-200">
                  <div>
                    <label className="block font-semibold mb-1">আপনার নাম *</label>
                    <input
                      required
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">মোবাইল নম্বর *</label>
                    <input
                      required
                      value={cPhone}
                      onChange={(e) => setCPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['inside_dhaka', 'ঢাকা', storeInfo.deliveryInsideDhaka ?? 60],
                        ['suburbs', 'পার্শ্ববর্তী', storeInfo.deliverySuburbs ?? 100],
                        ['outside_dhaka', 'বাইরে', storeInfo.deliveryOutsideDhaka ?? 120],
                      ] as const
                    ).map(([zKey, lbl, price]) => (
                      <button
                        key={zKey}
                        type="button"
                        onClick={() => handleZoneChange(zKey, false)}
                        style={cZone === zKey ? { borderColor: theme, color: theme } : undefined}
                        className={`py-2 px-1 rounded-lg border text-center ${
                          cZone === zKey ? 'font-bold bg-slate-50' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <div>{lbl}</div>
                        <div className="font-mono-num">{formatBDT(price)}</div>
                      </button>
                    ))}
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">জেলা *</label>
                    <select
                      value={cDistrict}
                      onChange={(e) => setCDistrict(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {BD_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">সম্পূর্ণ ডেলিভারি ঠিকানা *</label>
                    <textarea
                      required
                      rows={2}
                      value={cAddress}
                      onChange={(e) => setCAddress(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">নোট (ঐচ্ছিক)</label>
                    <input
                      value={cNotes}
                      onChange={(e) => setCNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="bg-slate-50 rounded-lg p-3 space-y-1">
                    <div className="flex justify-between">
                      <span>প্রোডাক্ট মূল্য</span>
                      <span className="font-mono-num">{formatBDT(cartSubtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>ডেলিভারি চার্জ ({cDistrict})</span>
                      <span className="font-mono-num">{formatBDT(cartDelivery)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200">
                      <span>সর্বমোট (COD)</span>
                      <span style={{ color: theme }} className="font-mono-num">
                        {formatBDT(cartTotal)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingCart}
                    style={{ backgroundColor: theme }}
                    className="w-full py-2.5 text-white font-bold rounded-lg disabled:opacity-50"
                  >
                    {submittingCart ? 'সাবমিট হচ্ছে...' : 'ক্যাশ অন ডেলিভারিতে অর্ডার করুন'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* PARCEL TRACKING MODAL */}
      {parcelTrackOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <PackageSearch className="w-4 h-4" style={{ color: theme }} /> পার্সেল কোথায় দেখুন
              </h3>
              <button type="button" onClick={() => setParcelTrackOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block font-semibold">অর্ডার নম্বর বা মোবাইল নম্বর লিখুন</label>
              <input
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                placeholder="যেমন: #ORD-12345 বা 01XXXXXXXXX"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono-num"
              />
            </div>
            {trackQuery.trim() ? (
              trackedMatch ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-[#172033]">
                      {trackedMatch.orderNumber}
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-50 text-[#07865F] rounded font-bold">
                      {trackedMatch.status === 'Pending' ? 'অর্ডার গ্রহণ হয়েছে' : trackedMatch.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    {trackedMatch.customerName} · {trackedMatch.address}
                  </p>
                  <p className="font-mono-num font-bold" style={{ color: theme }}>
                    মোট: {formatBDT(trackedMatch.totalAmount)}
                  </p>
                </div>
              ) : (
                <p className="text-slate-500 text-center py-3">
                  এই ব্রাউজারে এই অর্ডার নম্বর পাওয়া যায়নি। সাহায্যের জন্য কল করুন{' '}
                  <span className="font-mono-num font-bold">{storeInfo.phone || ''}</span>।
                </p>
              )
            ) : (
              <p className="text-slate-400 text-center py-2">
                আপনার অর্ডারের স্ট্যাটাস দেখতে নম্বর লিখে খুঁজুন
              </p>
            )}
          </div>
        </div>
      )}

      {/* MY ORDERS MODAL */}
      {myOrdersOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <User className="w-4 h-4" style={{ color: theme }} /> আমার অর্ডারসমূহ ({localOrders.length})
              </h3>
              <button type="button" onClick={() => setMyOrdersOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {localOrders.length === 0 ? (
              <p className="py-10 text-center text-slate-400">আপনি এখনো এই ডিভাইস থেকে কোনো অর্ডার করেননি</p>
            ) : (
              <div className="divide-y divide-slate-200">
                {localOrders.map((ord) => (
                  <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold font-mono-num text-[#172033]">{ord.orderNumber}</p>
                      <p className="text-slate-500 mt-0.5">
                        {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(ord.createdAtIso).toLocaleDateString('bn-BD')}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <p className="font-mono-num font-bold" style={{ color: theme }}>
                        {formatBDT(ord.totalAmount)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedOrder(ord);
                          setMyOrdersOpen(false);
                        }}
                        className="text-[11px] font-semibold underline text-slate-600"
                      >
                        বিস্তারিত দেখুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* POLICY MODAL */}
      {policyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold">{POLICY_COPY[policyModal].title}</h3>
              <button type="button" onClick={() => setPolicyModal(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed">{POLICY_COPY[policyModal].body}</p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                style={{ backgroundColor: theme }}
                className="px-4 py-2 text-white font-semibold rounded-lg"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
