# ShopManager BD — Security Specification & Dirty Dozen TDD

## 1. Data Invariants
1. **Multi-Tenant Isolation**: Every store subcollection (`/stores/{storeId}/...`) requires `isStoreMember(storeId)` (verified via parent `/stores/{storeId}.ownerUid == request.auth.uid` or `/stores/{storeId}/members/{request.auth.uid}`) or `isAdmin()`. Merchant A can never read or write Merchant B's documents.
2. **Email Verification Gate**: All authenticated read/write operations require `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerUid`, `storeId`, and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Role Escalation Prevention**: Users cannot assign themselves `role: 'super_admin'` in `/users/{uid}` or write to `/admins/{uid}`.
5. **PII Isolation**: Public storefront projections (`/public_stores/{slug}`) never expose `purchasePrice`, financial transactions, or customer phone/address lists.
6. **Inventory & Financial Ledger Integrity**: Transactions and inventory adjustments require valid numeric amounts and strict field allowlists.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-Tenant Order Read**: Merchant A (`uidA`) attempts `get(/stores/storeB/orders/ord1)`.
2. **Cross-Tenant Order List**: Merchant A (`uidA`) attempts `list(/stores/storeB/orders)`.
3. **Cross-Tenant Product Write**: Merchant A (`uidA`) attempts `create(/stores/storeB/products/p1)` with `storeId: 'storeB'`.
4. **Privilege Escalation on User Profile**: Merchant A (`uidA`) attempts `create(/users/uidA)` with `role: 'super_admin'`.
5. **Admin Registry Tampering**: Non-admin (`uidA`) attempts `create(/admins/uidA)`.
6. **Shadow Ghost Field Injection**: Merchant A (`uidA`) attempts `create(/stores/storeA/orders/ord99)` including unallowed field `isVerifiedHack: true`.
7. **Unverified Email Spoofing**: User with `email: 'rkranapro@gmail.com'` and `email_verified: false` attempts admin read of `/stores/storeB/orders`.
8. **ID Poisoning**: Merchant A attempts `create(/stores/storeA/products/invalid$id*123)` with non-alphanumeric ID.
9. **Owner Hijack Update**: Merchant A attempts `update(/stores/storeA)` changing `ownerUid` to `uidB`.
10. **Immutable Timestamp Forgery**: Merchant A attempts `create(/stores/storeA/orders/ord1)` with backdated client `createdAt`.
11. **Public Storefront PII Write**: Unauthenticated visitor attempts `update(/public_stores/rakib-fashion)` or `list(/stores/storeA/customers)`.
12. **Support Ticket Cross-Tenant Snooping**: Merchant A attempts `get(/support_tickets/ticket_from_storeB)`.
