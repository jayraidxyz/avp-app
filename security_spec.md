# AVP100x & Toxicology Archive Security Specification

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `/users/{userId}` contains `email` and `photoURL`. Only the authenticated, email-verified user whose `request.auth.uid == userId` may read or write their profile.
2. **Parent Master Gate**: All subcollections under `/users/{userId}` (`bookmarks`, `audits`, `scans`, `watchlist`, `trackRecord`, `promptPresets`, `promptHistory`) require an existing parent `/users/{userId}` document (`exists(...)`) and matching `userId == request.auth.uid`.
3. **Immutable Ownership & Timestamps**: `uid`, `userId`, path IDs (`docId`, `scanId`, `itemKey`, `presetId`, `entryId`), and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Strict Key, Size & Bounded Array Enforcement**: No ghost/shadow fields (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update). All strings enforce `.size()` upper bounds matching `firebase-blueprint.json`. Arrays (`stages` <= 5, `outcomeHistory` <= 25) are strictly bounded and first-element type checked.
5. **Immutable Run Logs**: `promptHistory` entries cannot be updated after creation (create/delete/read only).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write** to `/users/uid1`: Expect `PERMISSION_DENIED`.
2. **Unverified email write** (`email_verified: false`) to `/users/uid1/scans/s1`: Expect `PERMISSION_DENIED`.
3. **Cross-user PII or vault read** (`uid2` reading `/users/uid1/trackRecord/s1`): Expect `PERMISSION_DENIED`.
4. **Shadow field injection** on `/users/uid1/watchlist/sol_abc` (`isAdmin: true`): Expect `PERMISSION_DENIED`.
5. **Identity spoofing** on `/users/uid1/scans/s1` (`userId: "uid2"`): Expect `PERMISSION_DENIED`.
6. **ID poisoning** with invalid characters (`/users/uid1/watchlist/solana:abc` or 1.5KB ID): Expect `PERMISSION_DENIED`.
7. **Orphaned subcollection write** when `/users/uid1` does not exist: Expect `PERMISSION_DENIED`.
8. **Client timestamp forgery** (`createdAt` != `request.time`): Expect `PERMISSION_DENIED`.
9. **Immutable field mutation** (`createdAt` or `scanId` altered on `trackRecord` update): Expect `PERMISSION_DENIED`.
10. **Score range poisoning** (`score: 999` or negative number on `scans` / `audits`): Expect `PERMISSION_DENIED`.
11. **Unbounded array attack** (`stages.size() == 20` or `outcomeHistory.size() == 50`): Expect `PERMISSION_DENIED`.
12. **Blanket list scraping** across `/users` or cross-user `list` query: Expect `PERMISSION_DENIED`.
