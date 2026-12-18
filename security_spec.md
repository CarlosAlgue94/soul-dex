# SoulDex Security Specification (Firestore Rules)

## 1. Data Invariants
- Every `Cover` document must have `visibility == 'public'`, `authorUid == request.auth.uid`, valid `bossId`, bounded string sizes, `likesCount == 0` on creation, and `createdAt == request.time`.
- `AudioChunk` documents belong strictly to an existing parent `Cover` owned by `request.auth.uid` (`get(/databases/$(database)/documents/covers/$(coverId)).data.authorUid == request.auth.uid`), are immutable (`update: if false`), and cap payload at 260,000 chars and `index` in `0..17`.
- `CoverLike` documents (`covers/{coverId}/likes/{userId}`) require `userId == request.auth.uid` and enforce atomic pairing (`getAfter`) with `covers/{coverId}.likesCount` (`+1` on create, `-1` on delete).
- `UserProfile` documents (`users/{userId}`) are strictly private (`request.auth.uid == userId` for get/write; `list: if false`) so no PII leaks.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `create` on `/covers/{coverId}`.
2. Verified-spoofed `create` where `authorUid` does not match `request.auth.uid`.
3. `create` on `/covers/{coverId}` with `likesCount: 999` (initial like inflation).
4. `create` on `/covers/{coverId}` with an extra shadow field (`isFeatured: true`).
5. `create` on `/covers/{coverId}` with a client-forged `createdAt` not equal to `request.time`.
6. `create` on `/covers/{coverId}` with `externalUrl: "javascript:alert(1)"` when `audioSource == 'external'`.
7. `create` on `/covers/{coverId}` with oversized `title` (> 80 chars) or `notes` (> 280 chars).
8. `update` on `/covers/{coverId}` by non-owner modifying `title` or `instrument`.
9. `update` on `/covers/{coverId}` incrementing `likesCount` without creating `/covers/{coverId}/likes/{uid}` atomically.
10. `create` on `/covers/{coverId}/audioChunks/0` by a user who does NOT own the parent cover.
11. `update` on `/covers/{coverId}/audioChunks/0` (audio chunks are immutable).
12. `get` or `list` on `/users/{otherUserId}` by a different user.
