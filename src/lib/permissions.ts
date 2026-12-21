import { MemberRole, Store, StoreMember } from '../types';

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'মালিক',
  admin: 'অ্যাডমিন',
  manager: 'ম্যানেজার',
  confirmation_agent: 'কনফার্মেশন এজেন্ট',
  packer: 'প্যাকার',
  accountant: 'অ্যাকাউন্ট্যান্ট',
  cashier: 'ক্যাশিয়ার',
  rider: 'রাইডার',
  order_agent: 'অর্ডার এজেন্ট',
  delivery_manager: 'ডেলিভারি ম্যানেজার',
  inventory_manager: 'ইনভেন্টরি ম্যানেজার',
  support_agent: 'সাপোর্ট এজেন্ট',
};

export const SELECTABLE_STAFF_ROLES: Array<{ value: MemberRole; label: string }> = [
  { value: 'manager', label: 'ম্যানেজার' },
  { value: 'confirmation_agent', label: 'কনফার্মেশন এজেন্ট' },
  { value: 'packer', label: 'প্যাকার' },
  { value: 'accountant', label: 'অ্যাকাউন্ট্যান্ট' },
  { value: 'cashier', label: 'ক্যাশিয়ার' },
  { value: 'rider', label: 'রাইডার' },
];

export function getDefaultPermissionsForRole(r: MemberRole) {
  switch (r) {
    case 'owner':
    case 'admin':
    case 'manager':
      return { canFin: true, canOrd: true, canInv: true, canCour: true, canTeam: true };
    case 'confirmation_agent':
    case 'order_agent':
    case 'support_agent':
      return { canFin: false, canOrd: true, canInv: false, canCour: false, canTeam: false };
    case 'packer':
    case 'inventory_manager':
      return { canFin: false, canOrd: true, canInv: true, canCour: true, canTeam: false };
    case 'accountant':
      return { canFin: true, canOrd: false, canInv: false, canCour: false, canTeam: false };
    case 'cashier':
      return { canFin: true, canOrd: true, canInv: false, canCour: false, canTeam: false };
    case 'rider':
    case 'delivery_manager':
      return { canFin: false, canOrd: false, canInv: false, canCour: true, canTeam: false };
    default:
      return { canFin: false, canOrd: true, canInv: false, canCour: false, canTeam: false };
  }
}

export interface MemberCapabilities {
  isOwner: boolean;
  role: MemberRole;
  roleLabel: string;
  canManageOrders: boolean;
  canManageCourier: boolean;
  canManageInventory: boolean;
  canViewFinancials: boolean;
  canManageTeam: boolean;
  canAccessPos: boolean;
  canAccessMarketing: boolean;
  canAccessOnlineShop: boolean;
  canAccessCourierSettings: boolean;
  canAccessReports: boolean;
  canAccessStoreSettings: boolean;
  canAccessBilling: boolean;
}

export function getMemberCapabilities(
  currentMember: StoreMember | null,
  activeStore: Store | null,
  uid?: string | null
): MemberCapabilities {
  const isOwner = Boolean(
    (activeStore && uid && activeStore.ownerUid === uid) ||
    currentMember?.role === 'owner'
  );

  const role: MemberRole = isOwner ? 'owner' : currentMember?.role || 'order_agent';
  const roleLabel = ROLE_LABELS[role] || role;

  if (isOwner) {
    return {
      isOwner: true,
      role: 'owner',
      roleLabel: ROLE_LABELS.owner,
      canManageOrders: true,
      canManageCourier: true,
      canManageInventory: true,
      canViewFinancials: true,
      canManageTeam: true,
      canAccessPos: true,
      canAccessMarketing: true,
      canAccessOnlineShop: true,
      canAccessCourierSettings: true,
      canAccessReports: true,
      canAccessStoreSettings: true,
      canAccessBilling: true,
    };
  }

  const canManageOrders = Boolean(currentMember?.canManageOrders);
  const canManageCourier = Boolean(currentMember?.canManageCourier);
  const canManageInventory = Boolean(currentMember?.canManageInventory);
  const canViewFinancials = Boolean(currentMember?.canViewFinancials);
  const canManageTeam = Boolean(currentMember?.canManageTeam);

  return {
    isOwner: false,
    role,
    roleLabel,
    canManageOrders,
    canManageCourier,
    canManageInventory,
    canViewFinancials,
    canManageTeam,
    canAccessPos: canManageOrders && (role === 'cashier' || role === 'manager' || role === 'admin' || canViewFinancials),
    canAccessMarketing: (role === 'manager' || role === 'admin') && canManageOrders,
    canAccessOnlineShop: false,
    canAccessCourierSettings: canManageCourier,
    canAccessReports: canManageOrders || canManageCourier || canManageInventory || canViewFinancials,
    canAccessStoreSettings: false,
    canAccessBilling: canViewFinancials,
  };
}
