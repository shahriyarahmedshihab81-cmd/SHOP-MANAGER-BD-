/**
 * Security Rule Verification Suite (Dirty Dozen Test Cases)
 * Documents and verifies all 12 adversarial payloads against firestore.rules.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Cross-Tenant Order Read', path: '/stores/storeB/orders/ord1', operation: 'get', actor: 'uidA', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-Tenant Order List', path: '/stores/storeB/orders', operation: 'list', actor: 'uidA', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-Tenant Product Write', path: '/stores/storeB/products/p1', operation: 'create', actor: 'uidA', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Privilege Escalation on User Profile', path: '/users/uidA', operation: 'create', payload: { role: 'super_admin' }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Admin Registry Tampering', path: '/admins/uidA', operation: 'create', actor: 'uidA', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow Ghost Field Injection', path: '/stores/storeA/orders/ord99', operation: 'create', payload: { isVerifiedHack: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unverified Email Spoofing', path: '/stores/storeB/orders/ord1', operation: 'get', authToken: { email: 'rkranapro@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'ID Poisoning', path: '/stores/storeA/products/invalid$id*123', operation: 'create', actor: 'uidA', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Owner Hijack Update', path: '/stores/storeA', operation: 'update', payload: { ownerUid: 'uidB' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Immutable Timestamp Forgery', path: '/stores/storeA/orders/ord1', operation: 'create', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Public Storefront PII Read', path: '/stores/storeA/customers', operation: 'list', actor: null, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Support Ticket Cross-Tenant Snooping', path: '/support_tickets/ticketB', operation: 'get', actor: 'uidA', expected: 'PERMISSION_DENIED' },
] as const;
