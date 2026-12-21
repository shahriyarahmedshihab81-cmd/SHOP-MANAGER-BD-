import { Timestamp } from 'firebase/firestore';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Ready to Ship'
  | 'Packed'
  | 'On Hold'
  | 'Booked'
  | 'Picked Up'
  | 'In Transit'
  | 'Partial Delivery'
  | 'Delivered'
  | 'Returned'
  | 'Lost'
  | 'Cancelled';

export type CourierName = 'Steadfast' | 'Pathao' | 'RedX' | 'Paperfly' | 'CarryBee';

export type OrderSource =
  | 'facebook'
  | 'website'
  | 'messenger'
  | 'whatsapp'
  | 'phone'
  | 'pos'
  | 'daraz';

export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'sslcommerz' | 'cash' | 'bank';

export type MemberRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'confirmation_agent'
  | 'packer'
  | 'accountant'
  | 'cashier'
  | 'rider'
  | 'order_agent'
  | 'delivery_manager'
  | 'inventory_manager'
  | 'support_agent';

export type PlanId = 'free_trial' | 'starter' | 'business' | 'enterprise';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  activeStoreId?: string;
  role: 'merchant' | 'staff';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Store {
  id: string;
  ownerUid: string;
  name: string;
  slug: string;
  phone: string;
  email?: string;
  address?: string;
  orderPrefix: string;
  nextOrderNumber: number;
  plan: PlanId;
  subscriptionStatus: 'active' | 'trial' | 'expired' | 'suspended';
  deliveryInsideDhaka: number;
  deliverySuburbs: number;
  deliveryOutsideDhaka: number;
  storefrontEnabled: boolean;
  storefrontTheme?: string;
  storefrontTagline?: string;
  demoSeeded?: boolean;
  smsCredits: number;
  callCredits: number;
  aiCredits: number;
  walletBalance: number;
  autoCallEnabled?: boolean;
  autoCallStartHour?: number;
  autoCallEndHour?: number;
  autoCallScript?: string;
  autoCallMode?: 'ready_made' | 'custom';
  autoCallVoice?: 'female' | 'male';
  autoCallOrderScope?: 'all_pending' | 'website_only' | 'facebook_only' | 'high_risk';
  autoCallDelayMinutes?: number;
  autoCallUpdateStatusOnNoAnswer?: boolean;
  autoCallRetryCount?: number;
  autoCallRetryIntervalMinutes?: number;
  fbPixelId?: string;
  gaMeasurementId?: string;
  monthlyParcelVolume?: string;
  referralSource?: string;
  posEnabled?: boolean;
  deliveryManEnabled?: boolean;
  darazEnabled?: boolean;
  panelCallEnabled?: boolean;
  smsEnabled?: boolean;
  aiAssistantEnabled?: boolean;
  orderAssignmentMode?: 'manual' | 'round_robin' | 'shared_list';
  maxCallAttempts?: number;
  callIntervalMinutes?: number;
  autoCancelNoAnswer?: boolean;
  allowConfirmLowStock?: boolean;
  smsSettings?: Record<string, boolean>;
  smsTemplates?: Record<string, string>;
  ownerAlertPhone?: string;
  storeStatus?: 'active' | 'inactive';
  storefrontThemePreset?: 'noir' | 'emerald' | 'heritage' | 'rose' | 'gadget';
  storefrontFont?: string;
  storefrontHeroLayout?: 'banner' | 'split' | 'minimal';
  logoUrl?: string;
  faviconUrl?: string;
  customDomain?: string;
  packBeforeBook?: boolean;
  requirePackingPhoto?: boolean;
  minPackingPhotos?: number;
  requireProductScan?: boolean;
  returnLostDays?: number;
  requireDamagedPhoto?: boolean;
  autoClaimOvercharge?: boolean;
  claimChargeTolerance?: number;
  claimFollowupDays?: number;
  claimAfterDeliveryDays?: number;
  defaultParcelWeightKg?: number;
  deliveryDaysInsideDhaka?: number;
  deliveryDaysSuburbs?: number;
  deliveryDaysOutsideDhaka?: number;
  pickupSlaHours?: number;
  stuckSlaHours?: number;
  lostSlaDays?: number;
  riderFeePerDelivery?: number;
  riderMaxRetries?: number;
  posReceiptFooter?: string;
  customerMessageTemplates?: {
    confirmPrompt?: string;
    shippedNotice?: string;
    deliveredThanks?: string;
    dueReminder?: string;
  };
  announcementText?: string;
  announcementEnabled?: boolean;
  socialFacebook?: string;
  socialInstagram?: string;
  socialWhatsapp?: string;
  seoTitle?: string;
  seoDescription?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StoreMember {
  id: string;
  uid: string;
  storeId: string;
  name: string;
  email?: string;
  phone?: string;
  role: MemberRole;
  salary?: number;
  status: 'active' | 'on_leave' | 'inactive';
  attendanceToday?: 'present' | 'absent' | 'late' | 'leave';
  canViewFinancials: boolean;
  canManageOrders: boolean;
  canManageInventory: boolean;
  canManageCourier: boolean;
  canManageTeam: boolean;
  lastLoginAt?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProductVariation {
  id: string;
  label: string;
  sku?: string;
  sellingPrice: number;
  purchasePrice?: number;
  stockQty: number;
}

export interface Product {
  id: string;
  storeId: string;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  unit?: string;
  productType?: 'standard' | 'raw_material' | 'combo' | 'service';
  status?: 'active' | 'inactive';
  description?: string;
  imageUrl?: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQty: number;
  lowStockAlert: number;
  size?: string;
  color?: string;
  weightGrams?: number;
  hasVariations?: boolean;
  variations?: ProductVariation[];
  comboItems?: Array<{ productId: string; name: string; quantity: number }>;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku?: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  purchasePrice?: number;
  total: number;
}

export interface CallAttemptLog {
  timestamp: string;
  outcome: 'confirmed' | 'no_answer' | 'call_later' | 'cancelled' | 'auto_call';
  note?: string;
  agentName?: string;
}

export interface Order {
  id: string;
  storeId: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  altPhone?: string;
  address: string;
  district?: string;
  upazila?: string;
  source?: OrderSource;
  items?: OrderItem[];
  subtotal?: number;
  discount?: number;
  deliveryDiscount?: number;
  deliveryCharge?: number;
  advancePaid?: number;
  totalAmount: number;
  paymentMethod?: PaymentMethod;
  paidTrxId?: string;
  status: OrderStatus;
  courierName?: CourierName | string;
  courierAccountId?: string;
  trackingCode?: string;
  fraudScore?: number;
  riskLevel?: 'Low Risk' | 'Medium Risk' | 'High Risk';
  callAttempts?: number;
  callHistory?: CallAttemptLog[];
  callbackAt?: string;
  stockDeducted?: boolean;
  notes?: string;
  courierNote?: string;
  internalNote?: string;
  assignedAgent?: string;
  isReseller?: boolean;
  isWholesale?: boolean;
  isFlagged?: boolean;
  weightKg?: number;
  returnReason?: string;
  returnType?: string;
  packedAt?: string;
  pickedUpAt?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Customer {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  altPhone?: string;
  email?: string;
  address?: string;
  district?: string;
  upazila?: string;
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  cancelledOrders: number;
  totalSpent: number;
  status?: 'active' | 'blocked' | 'inactive';
  smsOptIn?: boolean;
  tags?: string[];
  notes?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourierParcel {
  id: string;
  storeId: string;
  orderId: string;
  orderNumber: string;
  courier: CourierName;
  trackingCode: string;
  recipientName: string;
  recipientPhone: string;
  expectedCod: number;
  receivedCod: number;
  courierCharge: number;
  status: 'Booked' | 'Pickup Pending' | 'In Transit' | 'Delivered' | 'Issue' | 'Returned' | 'Cancelled';
  reconciliationStatus: 'pending' | 'matched' | 'short' | 'excess' | 'claimed';
  mode?: 'demo' | 'live';
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FinancialTransaction {
  id: string;
  storeId: string;
  type: 'income' | 'expense' | 'cod_settlement';
  category: string;
  amount: number;
  description?: string;
  referenceId?: string;
  accountId?: string;
  accountName?: string;
  trxId?: string;
  receiptUrl?: string;
  paymentType?: string;
  date: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InventoryTransaction {
  id: string;
  storeId: string;
  productId: string;
  productName: string;
  type: 'stock_in' | 'stock_out' | 'adjustment' | 'order_deduction' | 'return_restock';
  quantityChange: number;
  note?: string;
  referenceId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Campaign {
  id: string;
  storeId: string;
  kind: 'coupon' | 'campaign';
  title: string;
  code?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  usageCount: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Conversation {
  id: string;
  storeId: string;
  channel: 'messenger' | 'whatsapp' | 'instagram' | 'web';
  customerName: string;
  customerPhone?: string;
  lastMessage: string;
  unreadCount: number;
  status: 'open' | 'resolved';
  assignedAgent?: string;
  tags?: string[];
  internalNote?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InboxMessage {
  id: string;
  storeId: string;
  sender: 'customer' | 'agent';
  senderName: string;
  text: string;
  timestampLabel: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PosSale {
  id: string;
  storeId: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad' | 'due';
  paidAmount: number;
  dueAmount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ApiKeyRecord {
  id: string;
  storeId: string;
  label: string;
  maskedKey: string;
  permissions?: string[];
  active: boolean;
  lastUsed?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConnectedWebsiteRecord {
  id: string;
  storeId: string;
  name: string;
  url: string;
  platform: 'woocommerce' | 'shopify' | 'custom' | 'landing';
  webhookSecret?: string;
  active: boolean;
  lastOrderAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SmsLogRecord {
  id: string;
  storeId: string;
  recipientPhone: string;
  eventKey: string;
  message: string;
  creditsUsed: number;
  status: 'sent' | 'demo' | 'failed';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WebhookRecord {
  id: string;
  storeId: string;
  url: string;
  secretHint: string;
  events: string[];
  active: boolean;
  lastStatus?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupportTicket {
  id: string;
  storeId: string;
  userId: string;
  storeName?: string;
  subject: string;
  category?: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  storeId: string;
  actorUid: string;
  actorName?: string;
  action: string;
  target?: string;
  details?: string;
  createdAt?: Timestamp;
}

export interface CourierAccountRecord {
  id: string;
  storeId: string;
  courier: CourierName;
  accountName: string;
  apiKeyHint: string;
  codChargePercent: number;
  isDefault: boolean;
  webhookSecret?: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RiderTripRecord {
  id: string;
  storeId: string;
  tripCode: string;
  riderName: string;
  riderPhone?: string;
  tripDate: string;
  parcelCount: number;
  expectedCod: number;
  collectedCash: number;
  status: 'in_delivery' | 'cash_due' | 'settled';
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourierClaimRecord {
  id: string;
  storeId: string;
  claimNumber: string;
  claimType: string;
  trackingCode?: string;
  courier: CourierName | string;
  amount: number;
  assignee?: string;
  status: 'open' | 'submitted' | 'settled' | 'rejected';
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CategoryRecord {
  id: string;
  storeId: string;
  name: string;
  parentId?: string;
  sortOrder?: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BrandRecord {
  id: string;
  storeId: string;
  name: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UnitRecord {
  id: string;
  storeId: string;
  name: string;
  shortName: string;
  allowFraction: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CashAccountRecord {
  id: string;
  storeId: string;
  name: string;
  type: 'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket' | 'gateway' | 'other';
  balance: number;
  isPrimary: boolean;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PosCounterRecord {
  id: string;
  storeId: string;
  name: string;
  cashAccountId?: string;
  bkashAccountId?: string;
  nagadAccountId?: string;
  cardAccountId?: string;
  status: 'free' | 'shift_active';
  activeCashier?: string;
  openingCash?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StorePageRecord {
  id: string;
  storeId: string;
  title: string;
  slug: string;
  content: string;
  active: boolean;
  isSystem?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LandingPageRecord {
  id: string;
  storeId: string;
  title: string;
  slug: string;
  productId?: string;
  status: 'draft' | 'published' | 'inactive';
  blocks: Array<{
    id: string;
    type: 'hero' | 'features' | 'reviews' | 'order_form' | 'countdown';
    heading: string;
    subheading?: string;
    items?: string[];
  }>;
  views: number;
  ordersCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

