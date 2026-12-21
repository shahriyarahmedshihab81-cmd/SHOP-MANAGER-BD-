import { doc, serverTimestamp, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from './firebase';
import { Product, Store } from '../types';

export async function syncPublicStoreDoc(
  store: Store,
  overrides?: Partial<{
    name: string;
    slug: string;
    phone: string;
    tagline: string;
    themeColor: string;
    themePreset: string;
    fontFamily: string;
    heroLayout: string;
    logoUrl: string;
    faviconUrl: string;
    customDomain: string;
    announcementEnabled: boolean;
    announcementText: string;
    socialFacebook: string;
    socialInstagram: string;
    socialWhatsapp: string;
    seoTitle: string;
    seoDescription: string;
    deliveryInsideDhaka: number;
    deliverySuburbs: number;
    deliveryOutsideDhaka: number;
    storefrontEnabled: boolean;
  }>,
  previousSlug?: string
) {
  const targetSlug = (overrides?.slug || store.slug || '').trim().toLowerCase();
  if (!targetSlug) return;

  const payload = {
    storeId: store.id,
    slug: targetSlug,
    name: overrides?.name ?? store.name,
    ownerUid: store.ownerUid,
    phone: overrides?.phone ?? store.phone ?? '',
    tagline:
      overrides?.tagline ??
      store.storefrontTagline ??
      'পছন্দের প্রোডাক্টটি সিলেক্ট করুন, বিস্তারিত দেখে ঘরে বসেই অর্ডার করুন। প্রোডাক্ট হাতে পেয়ে টাকা দেবেন।',
    themeColor: overrides?.themeColor ?? store.storefrontTheme ?? '#1E3A8A',
    themePreset: overrides?.themePreset ?? store.storefrontThemePreset ?? 'emerald',
    fontFamily: overrides?.fontFamily ?? store.storefrontFont ?? 'Noto Sans Bengali',
    heroLayout: overrides?.heroLayout ?? store.storefrontHeroLayout ?? 'banner',
    logoUrl: overrides?.logoUrl ?? store.logoUrl ?? '',
    faviconUrl: overrides?.faviconUrl ?? store.faviconUrl ?? '',
    customDomain: overrides?.customDomain ?? store.customDomain ?? '',
    announcementEnabled: overrides?.announcementEnabled ?? store.announcementEnabled ?? false,
    announcementText: overrides?.announcementText ?? store.announcementText ?? '',
    socialFacebook: overrides?.socialFacebook ?? store.socialFacebook ?? '',
    socialInstagram: overrides?.socialInstagram ?? store.socialInstagram ?? '',
    socialWhatsapp: overrides?.socialWhatsapp ?? store.socialWhatsapp ?? '',
    seoTitle: overrides?.seoTitle ?? store.seoTitle ?? store.name,
    seoDescription: overrides?.seoDescription ?? store.seoDescription ?? store.storefrontTagline ?? '',
    deliveryInsideDhaka: overrides?.deliveryInsideDhaka ?? store.deliveryInsideDhaka ?? 60,
    deliverySuburbs: overrides?.deliverySuburbs ?? store.deliverySuburbs ?? 100,
    deliveryOutsideDhaka: overrides?.deliveryOutsideDhaka ?? store.deliveryOutsideDhaka ?? 120,
    storefrontEnabled: overrides?.storefrontEnabled ?? store.storefrontEnabled ?? true,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'public_stores', targetSlug), payload, { merge: true });

  if (previousSlug && previousSlug !== targetSlug) {
    try {
      await deleteDoc(doc(db, 'public_stores', previousSlug));
    } catch {
      // ignore if old projection doesn't exist
    }
  }
}

export async function syncPublicProductDoc(slug: string, product: Product) {
  const cleanSlug = (slug || '').trim().toLowerCase();
  if (!cleanSlug || !product?.id) return;
  // Strictly omit purchasePrice from public projection
  await setDoc(
    doc(db, 'public_stores', cleanSlug, 'products', product.id),
    {
      id: product.id,
      storeId: product.storeId,
      name: product.name,
      sku: product.sku || '',
      category: product.category || 'পণ্য',
      description: product.description || '',
      imageUrl: product.imageUrl || '',
      sellingPrice: product.sellingPrice,
      stockQty: product.stockQty,
      size: product.size || '',
      color: product.color || '',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function syncAllPublicProducts(store: Store, products: Product[], slugOverride?: string) {
  const targetSlug = (slugOverride || store.slug || '').trim().toLowerCase();
  if (!targetSlug) return;
  await syncPublicStoreDoc(store, { slug: targetSlug });
  await Promise.all(products.map((p) => syncPublicProductDoc(targetSlug, p)));
}
