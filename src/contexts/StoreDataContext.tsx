import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  increment,
  serverTimestamp,
  getDocs,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  Product,
  Order,
  Customer,
  CourierParcel,
  FinancialTransaction,
  StoreMember,
  Conversation,
  Campaign,
  PosSale,
  ApiKeyRecord,
  WebhookRecord,
  InventoryTransaction,
  OrderStatus,
  CourierName,
  OrderItem,
} from '../types';
import { analyzeCustomerFraud, createSafeId, normalizeBDPhone } from '../lib/formatters';
import { seedStoreDemoData } from '../lib/demoSeeder';
import { syncPublicProductDoc } from '../lib/storeSync';

interface StoreDataContextValue {
  products: Product[];
  orders: Order[];
  customers: Customer[];
  parcels: CourierParcel[];
  transactions: FinancialTransaction[];
  members: StoreMember[];
  conversations: Conversation[];
  campaigns: Campaign[];
  posSales: PosSale[];
  apiKeys: ApiKeyRecord[];
  webhooks: WebhookRecord[];
  inventoryLogs: InventoryTransaction[];
  loadingData: boolean;
  createOrder: (input: {
    customerName: string;
    customerPhone: string;
    altPhone?: string;
    address: string;
    district?: string;
    upazila?: string;
    source?: Order['source'];
    items: OrderItem[];
    discount: number;
    deliveryCharge: number;
    advancePaid: number;
    paymentMethod: Order['paymentMethod'];
    notes?: string;
    courierNote?: string;
    internalNote?: string;
    assignedAgent?: string;
    deliveryDiscount?: number;
    weightKg?: number;
    isReseller?: boolean;
    isWholesale?: boolean;
    status?: OrderStatus;
  }) => Promise<Order>;
  updateOrderStatus: (order: Order, newStatus: OrderStatus, extraNote?: string) => Promise<void>;
  updateOrderFields: (orderId: string, fields: Partial<Order>) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  bookCourierParcel: (order: Order, courier: CourierName) => Promise<CourierParcel>;
  addProduct: (p: Omit<Product, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateProduct: (productId: string, fields: Partial<Product>) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  adjustProductStock: (
    product: Product,
    delta: number,
    type: InventoryTransaction['type'],
    note: string
  ) => Promise<void>;
  addTransaction: (tx: Omit<FinancialTransaction, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  deleteTransaction: (txId: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  logAudit: (action: string, target: string, details?: string) => Promise<void>;
}

const StoreDataContext = createContext<StoreDataContextValue | null>(null);

export const StoreDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeStore, user, userProfile, refreshStores, hasVerifiedAccess } = useAuth();
  const storeId = activeStore?.id || '';
  const uid = user?.uid || '';

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [parcels, setParcels] = useState<CourierParcel[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [members, setMembers] = useState<StoreMember[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [posSales, setPosSales] = useState<PosSale[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookRecord[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryTransaction[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    if (!storeId || !uid || !hasVerifiedAccess) {
      setProducts([]);
      setOrders([]);
      setCustomers([]);
      setParcels([]);
      setTransactions([]);
      setMembers([]);
      setConversations([]);
      setCampaigns([]);
      setPosSales([]);
      setApiKeys([]);
      setWebhooks([]);
      setInventoryLogs([]);
      return;
    }

    setLoadingData(true);
    const unsubs: (() => void)[] = [];

    const subscribeCol = <T,>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxItems = 150
    ) => {
      const path = `stores/${storeId}/${subName}`;
      const q = query(collection(db, 'stores', storeId, subName), orderBy('createdAt', 'desc'), limit(maxItems));
      const u = onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => d.data() as T));
          setLoadingData(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, path)
      );
      unsubs.push(u);
    };

    subscribeCol<Product>('products', setProducts, 150);
    subscribeCol<Order>('orders', setOrders, 200);
    subscribeCol<Customer>('customers', setCustomers, 150);
    subscribeCol<CourierParcel>('courier_parcels', setParcels, 150);
    subscribeCol<FinancialTransaction>('transactions', setTransactions, 200);
    subscribeCol<StoreMember>('members', setMembers, 50);
    subscribeCol<Conversation>('conversations', setConversations, 60);
    subscribeCol<Campaign>('campaigns', setCampaigns, 50);
    subscribeCol<PosSale>('pos_sales', setPosSales, 100);
    subscribeCol<ApiKeyRecord>('api_keys', setApiKeys, 25);
    subscribeCol<WebhookRecord>('webhooks', setWebhooks, 25);
    subscribeCol<InventoryTransaction>('inventory_transactions', setInventoryLogs, 100);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [storeId, uid, hasVerifiedAccess]);

  const logAudit = useCallback(
    async (action: string, target: string, details = '') => {
      if (!storeId || !uid) return;
      const id = createSafeId('log');
      try {
        await setDoc(doc(db, 'audit_logs', id), {
          id,
          storeId,
          actorUid: uid,
          actorName: userProfile?.name || user?.email || 'User',
          action,
          target,
          details,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking audit log
      }
    },
    [storeId, uid, userProfile?.name, user?.email]
  );

  const addTransaction = useCallback(
    async (tx: Omit<FinancialTransaction, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>) => {
      if (!storeId) return false;
      // Prevent double counting by checking referenceId if supplied
      if (tx.referenceId) {
        const existingMatch = transactions.find(
          (t) => t.referenceId === tx.referenceId && t.type === tx.type && t.category === tx.category
        );
        if (existingMatch) return false;
      }
      const id = createSafeId('tx');
      try {
        await setDoc(doc(db, 'stores', storeId, 'transactions', id), {
          ...tx,
          id,
          storeId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}/transactions/${id}`);
      }
    },
    [storeId, transactions]
  );

  const adjustProductStock = useCallback(
    async (
      product: Product,
      delta: number,
      type: InventoryTransaction['type'],
      note: string
    ) => {
      if (!storeId) return;
      const nextStock = Math.max(0, product.stockQty + delta);
      const logId = createSafeId('inv');
      try {
        await updateDoc(doc(db, 'stores', storeId, 'products', product.id), {
          stockQty: nextStock,
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'stores', storeId, 'inventory_transactions', logId), {
          id: logId,
          storeId,
          productId: product.id,
          productName: product.name,
          type,
          quantityChange: delta,
          note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (activeStore?.slug) {
          syncPublicProductDoc(activeStore.slug, { ...product, stockQty: nextStock }).catch(() => {});
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/products/${product.id}`);
      }
    },
    [storeId, activeStore?.slug]
  );

  const createOrder: StoreDataContextValue['createOrder'] = async (input) => {
    if (!storeId || !activeStore) throw new Error('দোকান নির্বাচন করা নেই।');
    const normalizedPhone = normalizeBDPhone(input.customerPhone);
    const fraud = analyzeCustomerFraud(normalizedPhone, orders);

    // Find or create customer
    let customer = customers.find((c) => normalizeBDPhone(c.phone) === normalizedPhone);
    const customerId = customer?.id || createSafeId('cust');
    const subtotal = input.items.reduce((acc, i) => acc + i.total, 0);
    const deliveryDiscount = input.deliveryDiscount || 0;
    const totalAmount = Math.max(0, subtotal - input.discount + Math.max(0, input.deliveryCharge - deliveryDiscount));
    const orderNum = `#${activeStore.orderPrefix || 'ORD'}-${activeStore.nextOrderNumber || 101}`;
    const orderId = createSafeId('ord');
    const initialStatus: OrderStatus = input.status || 'Pending';
    const shouldDeduct = ['Confirmed', 'Processing', 'Ready to Ship', 'Booked', 'Picked Up', 'In Transit', 'Delivered'].includes(
      initialStatus
    );

    const newOrder: Order = {
      id: orderId,
      storeId,
      orderNumber: orderNum,
      customerId,
      customerName: input.customerName.trim(),
      customerPhone: normalizedPhone,
      altPhone: input.altPhone ? normalizeBDPhone(input.altPhone) : '',
      address: input.address.trim(),
      district: input.district || 'ঢাকা',
      upazila: input.upazila || '',
      source: input.source || 'facebook',
      items: input.items,
      subtotal,
      discount: input.discount,
      deliveryDiscount,
      deliveryCharge: input.deliveryCharge,
      advancePaid: input.advancePaid,
      totalAmount,
      paymentMethod: input.paymentMethod || 'cod',
      status: initialStatus,
      fraudScore: fraud.riskScore,
      riskLevel: fraud.riskLevel,
      callAttempts: 0,
      callHistory: [],
      stockDeducted: shouldDeduct,
      notes: input.notes || '',
      courierNote: input.courierNote || '',
      internalNote: input.internalNote || '',
      assignedAgent: input.assignedAgent || '',
      weightKg: input.weightKg ?? 0.5,
      isReseller: Boolean(input.isReseller),
      isWholesale: Boolean(input.isWholesale),
    };

    try {
      if (!customer) {
        await setDoc(doc(db, 'stores', storeId, 'customers', customerId), {
          id: customerId,
          storeId,
          name: newOrder.customerName,
          phone: normalizedPhone,
          address: newOrder.address,
          district: newOrder.district || 'ঢাকা',
          totalOrders: 1,
          deliveredOrders: initialStatus === 'Delivered' ? 1 : 0,
          returnedOrders: 0,
          cancelledOrders: 0,
          totalSpent: totalAmount,
          tags: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'stores', storeId, 'customers', customerId), {
          totalOrders: customer.totalOrders + 1,
          totalSpent: (customer.totalSpent || 0) + totalAmount,
          address: newOrder.address,
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(doc(db, 'stores', storeId, 'orders', orderId), {
        ...newOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'stores', storeId), {
        nextOrderNumber: increment(1),
        updatedAt: serverTimestamp(),
      });

      if (shouldDeduct) {
        for (const item of input.items) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            await adjustProductStock(prod, -item.quantity, 'order_deduction', `অর্ডার ${orderNum}`);
          }
        }
      }

      await logAudit('order.created', orderNum, `${newOrder.customerName} (${totalAmount} টাকা)`);
      await refreshStores();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}/orders/${orderId}`);
    }

    return newOrder;
  };

  const updateOrderStatus = async (order: Order, newStatus: OrderStatus, extraNote?: string) => {
    if (!storeId) return;
    const deductStatuses: OrderStatus[] = [
      'Confirmed',
      'Processing',
      'Ready to Ship',
      'Booked',
      'Picked Up',
      'In Transit',
      'Delivered',
    ];
    const restockStatuses: OrderStatus[] = ['Returned', 'Cancelled'];

    let nextStockDeducted = Boolean(order.stockDeducted);

    try {
      // Guard: deduct stock once when entering confirmed/fulfillment states
      if (deductStatuses.includes(newStatus) && !order.stockDeducted) {
        for (const item of order.items || []) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            await adjustProductStock(prod, -item.quantity, 'order_deduction', `অর্ডার ${order.orderNumber}`);
          }
        }
        nextStockDeducted = true;
      }

      // Guard: restock once if cancelled/returned after being deducted
      if (restockStatuses.includes(newStatus) && order.stockDeducted) {
        for (const item of order.items || []) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            await adjustProductStock(prod, item.quantity, 'return_restock', `${newStatus}: ${order.orderNumber}`);
          }
        }
        nextStockDeducted = false;
      }

      const updatePayload: Record<string, unknown> = {
        status: newStatus,
        stockDeducted: nextStockDeducted,
        updatedAt: serverTimestamp(),
      };
      if (extraNote !== undefined) {
        updatePayload.internalNote = extraNote;
      }

      await updateDoc(doc(db, 'stores', storeId, 'orders', order.id), updatePayload);

      // Update customer stats & ledger on Delivered / Returned / Cancelled
      if (order.customerId) {
        const cust = customers.find((c) => c.id === order.customerId);
        if (cust) {
          const custPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (newStatus === 'Delivered' && order.status !== 'Delivered') {
            custPatch.deliveredOrders = (cust.deliveredOrders || 0) + 1;
          } else if (newStatus === 'Returned' && order.status !== 'Returned') {
            custPatch.returnedOrders = (cust.returnedOrders || 0) + 1;
          } else if (newStatus === 'Cancelled' && order.status !== 'Cancelled') {
            custPatch.cancelledOrders = (cust.cancelledOrders || 0) + 1;
          }
          await updateDoc(doc(db, 'stores', storeId, 'customers', cust.id), custPatch);
        }
      }

      if (newStatus === 'Delivered') {
        const todayStr = new Date().toISOString().slice(0, 10);
        await addTransaction({
          type: 'income',
          category: 'প্রোডাক্ট বিক্রি',
          amount: order.totalAmount,
          description: `অর্ডার ${order.orderNumber} ডেলিভারি সম্পন্ন`,
          referenceId: order.id,
          date: todayStr,
        });
      }

      await logAudit('order.status_updated', order.orderNumber, `${order.status} → ${newStatus}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/orders/${order.id}`);
    }
  };

  const updateOrderFields = async (orderId: string, fields: Partial<Order>) => {
    if (!storeId) return;
    try {
      await updateDoc(doc(db, 'stores', storeId, 'orders', orderId), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/orders/${orderId}`);
    }
  };

  const deleteOrder = async (orderId: string) => {
    if (!storeId) return;
    try {
      await deleteDoc(doc(db, 'stores', storeId, 'orders', orderId));
      await logAudit('order.deleted', orderId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${storeId}/orders/${orderId}`);
    }
  };

  const bookCourierParcel = async (order: Order, courier: CourierName): Promise<CourierParcel> => {
    if (!storeId) throw new Error('দোকান নির্বাচন করা নেই।');
    const resp = await fetch('/api/couriers/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courier,
        orderNumber: order.orderNumber,
        recipientName: order.customerName,
        recipientPhone: order.customerPhone,
        address: order.address,
        district: order.district,
        codAmount: Math.max(0, order.totalAmount - (order.advancePaid || 0)),
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'কুরিয়ার বুকিং ব্যর্থ হয়েছে।');
    }

    const parcelId = createSafeId('pcl');
    const parcel: CourierParcel = {
      id: parcelId,
      storeId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      courier,
      trackingCode: data.trackingCode,
      recipientName: order.customerName,
      recipientPhone: order.customerPhone,
      expectedCod: Math.max(0, order.totalAmount - (order.advancePaid || 0)),
      receivedCod: 0,
      courierCharge: data.courierCharge,
      status: 'Booked',
      reconciliationStatus: 'pending',
      mode: data.mode,
    };

    try {
      await setDoc(doc(db, 'stores', storeId, 'courier_parcels', parcelId), {
        ...parcel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateOrderFields(order.id, {
        courierName: courier,
        trackingCode: data.trackingCode,
      });
      await updateOrderStatus(order, 'Booked');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}/courier_parcels/${parcelId}`);
    }

    return parcel;
  };

  const addProduct: StoreDataContextValue['addProduct'] = async (p) => {
    if (!storeId) return;
    const id = createSafeId('prod');
    try {
      await setDoc(doc(db, 'stores', storeId, 'products', id), {
        ...p,
        id,
        storeId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (activeStore?.slug) {
        syncPublicProductDoc(activeStore.slug, { ...p, id, storeId }).catch(() => {});
      }
      await logAudit('product.created', p.name, `SKU: ${p.sku}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}/products/${id}`);
    }
  };

  const updateProduct = async (productId: string, fields: Partial<Product>) => {
    if (!storeId) return;
    try {
      await updateDoc(doc(db, 'stores', storeId, 'products', productId), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
      if (activeStore?.slug) {
        const existing = products.find((item) => item.id === productId);
        if (existing) {
          syncPublicProductDoc(activeStore.slug, { ...existing, ...fields }).catch(() => {});
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/products/${productId}`);
    }
  };

  const deleteProduct = async (productId: string) => {
    if (!storeId) return;
    try {
      await deleteDoc(doc(db, 'stores', storeId, 'products', productId));
      if (activeStore?.slug) {
        deleteDoc(doc(db, 'public_stores', activeStore.slug, 'products', productId)).catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${storeId}/products/${productId}`);
    }
  };

  const deleteTransaction = async (txId: string) => {
    if (!storeId) return;
    try {
      await deleteDoc(doc(db, 'stores', storeId, 'transactions', txId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${storeId}/transactions/${txId}`);
    }
  };

  const loadDemoData = async () => {
    if (!storeId || !activeStore) return;
    await seedStoreDemoData(storeId, activeStore.orderPrefix || 'ORD');
    await refreshStores();
  };

  const clearDemoData = async () => {
    if (!storeId) return;
    const collections = ['products', 'orders', 'customers', 'courier_parcels', 'transactions', 'categories', 'conversations'];
    const batch = writeBatch(db);
    for (const colName of collections) {
      const snap = await getDocs(
        query(collection(db, 'stores', storeId, colName), where('isDemo', '==', true), limit(100))
      );
      snap.docs.forEach((d) => batch.delete(d.ref));
    }
    batch.update(doc(db, 'stores', storeId), {
      demoSeeded: false,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await refreshStores();
  };

  return (
    <StoreDataContext.Provider
      value={{
        products,
        orders,
        customers,
        parcels,
        transactions,
        members,
        conversations,
        campaigns,
        posSales,
        apiKeys,
        webhooks,
        inventoryLogs,
        loadingData,
        createOrder,
        updateOrderStatus,
        updateOrderFields,
        deleteOrder,
        bookCourierParcel,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustProductStock,
        addTransaction,
        deleteTransaction,
        loadDemoData,
        clearDemoData,
        logAudit,
      }}
    >
      {children}
    </StoreDataContext.Provider>
  );
};

export function useStoreData() {
  const ctx = useContext(StoreDataContext);
  if (!ctx) throw new Error('useStoreData must be used within StoreDataProvider');
  return ctx;
}
