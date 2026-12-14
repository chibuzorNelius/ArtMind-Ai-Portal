# ArtMind AI Portal — Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/favorites`, `/history`, `/collections`, `/analyses`) is strictly owned by `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. Users cannot read, list, create, update, or delete any document belonging to another `userId`.
3. Document IDs must satisfy `^[a-zA-Z0-9_-]+$` and `size <= 128` to prevent path-poisoning attacks.
4. All strings enforce strict `size()` ceilings and all arrays enforce bounded lengths (`<= 6` categories, `<= 50` collection artworks, `<= 10` similar artworks).
5. Server timestamps (`request.time`) are enforced on `createdAt`, `updatedAt`, and `viewedAt`; `userId` and `createdAt` are immutable once written.
6. Unrecognized ("shadow") fields are rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## Adversarial Dirty-Dozen Payloads (Must Return PERMISSION_DENIED)
1. Cross-user favorite write: User A writes `/users/userB/favorites/art-001`.
2. Identity spoofing inside body: User A writes `/users/userA/favorites/art-001` with `userId: "userB"`.
3. Shadow field injection: Write `/users/userA/favorites/art-001` with extra `isAdmin: true`.
4. Unverified email write: User with `email_verified: false` attempts create on `/users/userA`.
5. Oversized ID poisoning: Write `/users/userA/favorites/${"a".repeat(200)}`.
6. Timestamp backdating: Create with `createdAt` != `request.time`.
7. Immutable `createdAt` mutation: Update `/users/userA` changing `createdAt`.
8. Unbounded array attack: Create collection with 100 items in `artworkIds`.
9. Type confusion: Set `viewCount: "10"` (string instead of integer) in `/history/art-001`.
10. Cross-user PII read: User A attempts `get` on `/users/userB`.
11. Cross-user list scraping: User A attempts `list` on `/users/userB/favorites`.
12. Root collection probe: Any user attempts read/write on `/arbitrary/doc`.
