import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { Store, StoreMember, UserProfile } from '../types';
import { createSafeId, createStoreSlug, normalizeBDPhone } from '../lib/formatters';
import { sha256Hex } from '../lib/staffAuth';

const SUPER_ADMIN_EMAILS = new Set([
  'rkranapro@gmail.com',
  'shahriyarahmedshihab81@gmail.com',
  'shahriyarahmedshihab81@gamil.com',
  'shahriyar.ahmed0188@gmail.com',
]);

function formatStaffLoginTime(): string {
  try {
    return new Date().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date().toISOString().slice(0, 16).replace('T', ' ');
  }
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  hasVerifiedAccess: boolean;
  staffBlockedReason: string | null;
  userProfile: UserProfile | null;
  stores: Store[];
  activeStore: Store | null;
  currentMember: StoreMember | null;
  isSuperAdmin: boolean;
  needsStoreOnboarding: boolean;
  loadingStore: boolean;
  authError: string | null;
  retryAuth: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    name: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<{ needsVerification: boolean }>;
  completeStoreOnboarding: (params: {
    name: string;
    storeName: string;
    phone: string;
    slug?: string;
    orderPrefix?: string;
    monthlyParcelVolume?: string;
    referralSource?: string;
    posEnabled?: boolean;
    storefrontEnabled?: boolean;
    deliveryManEnabled?: boolean;
    darazEnabled?: boolean;
    panelCallEnabled?: boolean;
    autoCallEnabled?: boolean;
  }) => Promise<Store>;
  switchStore: (storeId: string) => Promise<void>;
  refreshStores: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasVerifiedAccess, setHasVerifiedAccess] = useState(false);
  const [staffBlockedReason, setStaffBlockedReason] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const [currentMember, setCurrentMember] = useState<StoreMember | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loadingStore, setLoadingStore] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const inFlightLoadRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const loadUserAndStores = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      inFlightLoadRef.current = null;
      setHasVerifiedAccess(false);
      setStaffBlockedReason(null);
      setAuthError(null);
      setUserProfile(null);
      setStores([]);
      setActiveStore(null);
      setCurrentMember(null);
      setIsSuperAdmin(false);
      return;
    }

    const uid = firebaseUser.uid;
    if (inFlightLoadRef.current && inFlightLoadRef.current.uid === uid) {
      return inFlightLoadRef.current.promise;
    }

    const run = async () => {
      setAuthError(null);
      try {
        await firebaseUser.getIdToken();
      } catch {
        // Proceed with cached token if refresh fails transiently
      }

      let verifiedStaffData: { storeId?: string; status?: string } | null = null;
    try {
      const vSnap = await getDoc(doc(db, 'verified_staff', uid));
      if (vSnap.exists()) {
        verifiedStaffData = vSnap.data() as { storeId?: string; status?: string };
      }
    } catch {
      verifiedStaffData = null;
    }

    const verifiedAccess = Boolean(firebaseUser.emailVerified || verifiedStaffData);
    setHasVerifiedAccess(verifiedAccess);

    if (!verifiedAccess) {
      setStaffBlockedReason(null);
      setUserProfile(null);
      setStores([]);
      setActiveStore(null);
      setCurrentMember(null);
      setIsSuperAdmin(false);
      return;
    }

    setLoadingStore(true);
    setStaffBlockedReason(null);
    try {
      // Check super admin status
      let adminStatus = SUPER_ADMIN_EMAILS.has((firebaseUser.email || '').trim().toLowerCase());
      if (!adminStatus) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', uid));
          adminStatus = adminDoc.exists();
        } catch {
          adminStatus = false;
        }
      }
      setIsSuperAdmin(adminStatus);

      // Load or bootstrap user profile (retry once after token refresh on permission-denied)
      const userRef = doc(db, 'users', uid);
      let profileSnap;
      try {
        profileSnap = await getDoc(userRef);
      } catch (err) {
        const isPermDenied =
          err instanceof Error &&
          (err.message.includes('Missing or insufficient permissions') ||
            (err as { code?: string }).code === 'permission-denied');
        if (isPermDenied) {
          try {
            await firebaseUser.getIdToken(true);
            profileSnap = await getDoc(userRef);
          } catch (retryErr) {
            handleFirestoreError(retryErr, OperationType.GET, `users/${uid}`);
          }
        } else {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      }

      let profile: UserProfile;
      if (!profileSnap.exists()) {
        profile = {
          uid,
          name: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ব্যবসায়ী').slice(0, 120),
          email: (firebaseUser.email || '').slice(0, 180),
          phone: (firebaseUser.phoneNumber || '').slice(0, 24),
          role: verifiedStaffData ? 'staff' : 'merchant',
        };
        try {
          await setDoc(userRef, {
            ...profile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        }
      } else {
        profile = profileSnap.data() as UserProfile;
      }
      setUserProfile(profile);

      // Load owned stores
      let storeSnap;
      try {
        const q = query(collection(db, 'stores'), where('ownerUid', '==', uid), limit(10));
        storeSnap = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'stores');
      }

      const ownedStores: Store[] = storeSnap.docs.map((d) => d.data() as Store);

      if (ownedStores.length > 0) {
        setStores(ownedStores);
        const chosen =
          ownedStores.find((s) => s.id === profile.activeStoreId) || ownedStores[0];
        setActiveStore(chosen);

        const memberRef = doc(db, 'stores', chosen.id, 'members', uid);
        try {
          const mSnap = await getDoc(memberRef);
          if (mSnap.exists()) {
            setCurrentMember(mSnap.data() as StoreMember);
          } else {
            setCurrentMember({
              id: uid,
              uid,
              storeId: chosen.id,
              name: profile.name,
              email: profile.email,
              phone: profile.phone,
              role: 'owner',
              status: 'active',
              canViewFinancials: true,
              canManageOrders: true,
              canManageInventory: true,
              canManageCourier: true,
              canManageTeam: true,
            });
          }
        } catch {
          setCurrentMember({
            id: uid,
            uid,
            storeId: chosen.id,
            name: profile.name,
            role: 'owner',
            status: 'active',
            canViewFinancials: true,
            canManageOrders: true,
            canManageInventory: true,
            canManageCourier: true,
            canManageTeam: true,
          });
        }
      } else {
        // Resolve staff membership via verified_staff or staff_directory
        let targetStoreId = verifiedStaffData?.storeId || '';
        let dirData: { storeId?: string; status?: string; memberId?: string } | null = null;

        if (!targetStoreId && firebaseUser.email) {
          try {
            const emailHash = await sha256Hex(firebaseUser.email);
            const dirSnap = await getDoc(doc(db, 'staff_directory', emailHash));
            if (dirSnap.exists()) {
              dirData = dirSnap.data() as { storeId?: string; status?: string; memberId?: string };
              targetStoreId = dirData.storeId || '';
            }
          } catch {
            dirData = null;
          }
        }

        if (targetStoreId) {
          try {
            const memberRef = doc(db, 'stores', targetStoreId, 'members', uid);
            const mSnap = await getDoc(memberRef);
            if (mSnap.exists()) {
              const memberData = mSnap.data() as StoreMember;
              if (memberData.status === 'inactive') {
                setStores([]);
                setActiveStore(null);
                setCurrentMember(memberData);
                setStaffBlockedReason(
                  'আপনার স্টাফ অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। দোকানের মালিকের সাথে যোগাযোগ করুন।'
                );
                return;
              }
              const sSnap = await getDoc(doc(db, 'stores', targetStoreId));
              if (sSnap.exists()) {
                const storeData = sSnap.data() as Store;
                setStores([storeData]);
                setActiveStore(storeData);
                setCurrentMember(memberData);
                setStaffBlockedReason(null);

                // Best-effort update lastLoginAt & activeStoreId
                updateDoc(memberRef, {
                  lastLoginAt: formatStaffLoginTime(),
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
                if (profile.activeStoreId !== targetStoreId) {
                  updateDoc(userRef, {
                    activeStoreId: targetStoreId,
                    updatedAt: serverTimestamp(),
                  }).catch(() => {});
                }
                return;
              }
            } else if (dirData?.storeId) {
              setStores([]);
              setActiveStore(null);
              setCurrentMember(null);
              setStaffBlockedReason(
                'আপনার স্টাফ অ্যাকাউন্টের পাসওয়ার্ড এখনো অ্যাক্টিভ করা হয়নি। মালিককে "স্টাফ এডিট" থেকে পাসওয়ার্ড সেভ করতে বলুন।'
              );
              return;
            }
          } catch {
            // Fall through if inactive or denied by security rules
            if (verifiedStaffData?.status === 'inactive' || dirData?.status === 'inactive') {
              setStores([]);
              setActiveStore(null);
              setCurrentMember(null);
              setStaffBlockedReason(
                'আপনার স্টাফ অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। দোকানের মালিকের সাথে যোগাযোগ করুন।'
              );
              return;
            }
          }
        }

        setStores([]);
        setActiveStore(null);
        setCurrentMember(null);
      }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
          setAuthError('ডাটাবেস অ্যাক্সেস অনুমোদন পাওয়া যায়নি। দয়া করে আবার চেষ্টা করুন অথবা পুনরায় লগইন করুন।');
        } else {
          setAuthError('ড্যাশবোর্ড তথ্য লোড করতে সমস্যা হয়েছে। দয়া করে আবার চেষ্টা করুন।');
        }
        throw err;
      } finally {
        setLoadingStore(false);
      }
    };

    const promise = run().finally(() => {
      if (inFlightLoadRef.current?.promise === promise) {
        inFlightLoadRef.current = null;
      }
    });
    inFlightLoadRef.current = { uid, promise };
    return promise;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      try {
        await loadUserAndStores(firebaseUser);
      } catch {
        // Error state already captured in authError and logged by handleFirestoreError
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadUserAndStores]);

  const retryAuth = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.getIdToken(true);
      await loadUserAndStores(auth.currentUser);
    } catch {
      // Error state already captured in authError
    }
  }, [loadUserAndStores]);

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await loadUserAndStores(cred.user);
  };

  const loginWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (!cred.user.emailVerified) {
      let isStaffVerified = false;
      try {
        const vSnap = await getDoc(doc(db, 'verified_staff', cred.user.uid));
        isStaffVerified = vSnap.exists();
      } catch {
        isStaffVerified = false;
      }
      if (!isStaffVerified) {
        await sendEmailVerification(cred.user);
        throw new Error('EMAIL_NOT_VERIFIED');
      }
    }
    await loadUserAndStores(cred.user);
  };

  const registerWithEmail = async (params: {
    name: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    await updateProfile(cred.user, { displayName: params.name.trim() });
    await sendEmailVerification(cred.user);
    // Save pending onboarding data locally so once verified it provisions automatically
    try {
      localStorage.setItem(
        `pending_store_${cred.user.uid}`,
        JSON.stringify({
          name: params.name.trim(),
          storeName: params.storeName.trim(),
          phone: normalizeBDPhone(params.phone),
        })
      );
    } catch {
      // ignore storage errors
    }
    return { needsVerification: true };
  };

  const completeStoreOnboarding = async (params: {
    name: string;
    storeName: string;
    phone: string;
    slug?: string;
    orderPrefix?: string;
    monthlyParcelVolume?: string;
    referralSource?: string;
    posEnabled?: boolean;
    storefrontEnabled?: boolean;
    deliveryManEnabled?: boolean;
    darazEnabled?: boolean;
    panelCallEnabled?: boolean;
    autoCallEnabled?: boolean;
  }): Promise<Store> => {
    if (!auth.currentUser) throw new Error('লগইন করা প্রয়োজন।');
    const uid = auth.currentUser.uid;
    const storeId = createSafeId('store');
    const slug = params.slug ? createStoreSlug(params.slug) : createStoreSlug(params.storeName);
    const normalizedPhone = normalizeBDPhone(params.phone);
    const cleanPrefix = (params.orderPrefix || 'ORD').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'ORD';

    const newStore: Store = {
      id: storeId,
      ownerUid: uid,
      name: params.storeName.trim(),
      slug,
      phone: normalizedPhone,
      email: auth.currentUser.email || '',
      address: 'ঢাকা, বাংলাদেশ',
      orderPrefix: cleanPrefix,
      nextOrderNumber: 1,
      plan: 'free_trial',
      subscriptionStatus: 'trial',
      deliveryInsideDhaka: 60,
      deliverySuburbs: 100,
      deliveryOutsideDhaka: 120,
      storefrontEnabled: params.storefrontEnabled ?? true,
      storefrontTheme: '#07865F',
      storefrontThemePreset: 'emerald',
      storefrontFont: 'Hind Siliguri',
      storefrontHeroLayout: 'banner',
      storefrontTagline: `${params.storeName.trim()} — বিশ্বস্ত অনলাইন শপ`,
      demoSeeded: false,
      smsCredits: 50,
      callCredits: 25,
      aiCredits: 20000,
      walletBalance: 0,
      autoCallEnabled: params.autoCallEnabled ?? true,
      autoCallStartHour: 9,
      autoCallEndHour: 21,
      autoCallScript: `আসসালামু আলাইকুম, ${params.storeName.trim()} থেকে বলছি। আপনার অর্ডারটি কনফার্ম করতে ১ চাপুন, বাতিল করতে ২ চাপুন।`,
      monthlyParcelVolume: params.monthlyParcelVolume || 'এখনো শুরু করিনি',
      referralSource: params.referralSource || '',
      posEnabled: params.posEnabled ?? false,
      deliveryManEnabled: params.deliveryManEnabled ?? false,
      darazEnabled: params.darazEnabled ?? false,
      panelCallEnabled: params.panelCallEnabled ?? false,
    };

    try {
      await setDoc(doc(db, 'stores', storeId), {
        ...newStore,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'stores', storeId, 'members', uid), {
        id: uid,
        uid,
        storeId,
        name: params.name.trim(),
        email: auth.currentUser.email || '',
        phone: normalizedPhone,
        role: 'owner',
        salary: 0,
        status: 'active',
        attendanceToday: 'present',
        canViewFinancials: true,
        canManageOrders: true,
        canManageInventory: true,
        canManageCourier: true,
        canManageTeam: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', uid), {
        name: params.name.trim(),
        phone: normalizedPhone,
        activeStoreId: storeId,
        updatedAt: serverTimestamp(),
      });

      // Sync public storefront projection (no PII)
      await setDoc(doc(db, 'public_stores', slug), {
        storeId,
        slug,
        name: newStore.name,
        ownerUid: uid,
        phone: normalizedPhone,
        tagline: newStore.storefrontTagline,
        themeColor: newStore.storefrontTheme,
        themePreset: newStore.storefrontThemePreset,
        fontFamily: newStore.storefrontFont,
        heroLayout: newStore.storefrontHeroLayout,
        deliveryInsideDhaka: newStore.deliveryInsideDhaka,
        deliverySuburbs: newStore.deliverySuburbs,
        deliveryOutsideDhaka: newStore.deliveryOutsideDhaka,
        storefrontEnabled: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}`);
    }

    await loadUserAndStores(auth.currentUser);
    return newStore;
  };

  const switchStore = async (storeId: string) => {
    if (!auth.currentUser) return;
    const found = stores.find((s) => s.id === storeId);
    if (!found) return;
    setActiveStore(found);
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        activeStoreId: storeId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
    }
  };

  const refreshStores = async () => {
    await loadUserAndStores(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
  };

  // Auto-complete onboarding if pending registration data exists in localStorage for newly verified email user
  useEffect(() => {
    if (!user || !user.emailVerified || loadingStore || stores.length > 0) return;
    try {
      const raw = localStorage.getItem(`pending_store_${user.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        localStorage.removeItem(`pending_store_${user.uid}`);
        completeStoreOnboarding(parsed).catch(console.error);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loadingStore, stores.length]);

  const needsStoreOnboarding = Boolean(
    authReady &&
      user &&
      hasVerifiedAccess &&
      !loadingStore &&
      !authError &&
      stores.length === 0 &&
      !staffBlockedReason
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        hasVerifiedAccess,
        staffBlockedReason,
        userProfile,
        stores,
        activeStore,
        currentMember,
        isSuperAdmin,
        needsStoreOnboarding,
        loadingStore,
        authError,
        retryAuth,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        completeStoreOnboarding,
        switchStore,
        refreshStores,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { sendPasswordResetEmail };
