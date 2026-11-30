# Security Specification — Kronos Chess Studio

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Every `UserVariant` at `/users/{userId}/variants/{variantId}` must have `ownerId == userId == request.auth.uid`, valid board dimensions (`4 <= width <= 12`, `4 <= height <= 12`), and strict parent existence verified via `exists()`.
3. Every `BackupSnapshot` at `/users/{userId}/backups/{backupId}` must belong to the parent `/users/{userId}`, carry `createdAt == request.time`, and bound `variantIds.size() <= 40`.
4. `PublicVariant` documents at `/publicVariants/{variantId}` are publicly readable, but creation/update/deletion is restricted exclusively to the authenticated verified `ownerId == request.auth.uid`.
5. Unrecognized keys ("shadow fields") and oversized IDs (>128 chars or non-alphanumeric) are rejected on all collections.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/users/uid1/variants/v1`.
2. Unverified email token writing to `/users/uid1`.
3. Identity spoofing: `uid1` creating `/users/uid1/variants/v1` with `ownerId: "uid2"`.
4. Cross-user read: `uid2` reading `/users/uid1` or `/users/uid1/backups/b1`.
5. Shadow field injection: adding `isAdmin: true` to `/users/uid1`.
6. Path ID poisoning: creating `/users/uid1/variants/bad$id..` with invalid characters.
7. Oversized title (>80 chars) in `UserVariant` or `PublicVariant`.
8. Invalid board dimensions (`width: 2` or `height: 99`) in `UserVariant`.
9. Unbounded `variantIds` list (>40 items) in `BackupSnapshot`.
10. Client-forged timestamp (`createdAt != request.time`) on `BackupSnapshot` creation.
11. Mutating immutable `ownerId` or `createdAt` during `UserVariant` update.
12. Deleting another user's `PublicVariant` (`uid2` deleting `uid1`'s document).
