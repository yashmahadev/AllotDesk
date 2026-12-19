# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **Master Gate & User Ownership Invariant**: Every subcollection record (`/users/{userId}/upiMaster/{upiDocId}`, `/users/{userId}/accounts/{accountId}`, `/users/{userId}/customIpos/{ipoId}`, `/users/{userId}/applications/{applicationId}`) can only exist if the parent `/users/{userId}` document exists and its `ownerId` matches `request.auth.uid`.
2. **Verified Identity Invariant**: All reads and writes require a signed-in Google user with `request.auth.token.email_verified == true` and `request.auth.uid == userId`.
3. **Immutable Ownership & Temporal Integrity**: `ownerId`, `id`, and `createdAt` cannot be modified after creation. Root workspace `updatedAt` must equal `request.time`.
4. **Strict Schema & Volumetric Bounds**: All documents must strictly match the exact required keys (`hasAll` and `hasOnly`), bounded string lengths, regex ID formats (`^[a-zA-Z0-9_\-]+$`), and numeric ranges.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Write**: Writing `/users/user_1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Writing `/users/user_1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Identity Spoofing**: User `user_1` writing to `/users/user_2/accounts/acc_1` with `ownerId: "user_2"` -> `PERMISSION_DENIED`.
4. **Payload Owner Mismatch**: User `user_1` writing to `/users/user_1/accounts/acc_1` with `ownerId: "user_2"` -> `PERMISSION_DENIED`.
5. **Orphaned Subcollection Write (Master Gate Bypass)**: User `user_1` writing to `/users/user_1/upiMaster/upi_1` when `/users/user_1` does not exist -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Updating `/users/user_1/accounts/acc_1` with an extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Creating `/users/user_1/accounts/bad$id!@#` with non-alphanumeric path ID -> `PERMISSION_DENIED`.
8. **String Overflow (Denial of Wallet)**: Creating an account with a 5,000-character `nickname` -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: Updating `createdAt` or `ownerId` on an existing `/users/user_1/upiMaster/upi_1` document -> `PERMISSION_DENIED`.
10. **Invalid Enum Value**: Setting `IpoApplication.status` to `"HACKED_STATUS"` -> `PERMISSION_DENIED`.
11. **Negative Capital Limit**: Setting `UpiMasterItem.totalCapitalLimitRs` to `-50000` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Setting `UserWorkspace.updatedAt` to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
