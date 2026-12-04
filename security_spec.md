# Virsa Firestore Security Specification

## 1. Data Invariants
1. Every document in `/heritage_entries/{entryId}` must conform strictly to the `HeritageEntry` schema with exact required keys (no shadow fields).
2. `entryId` must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. Unauthenticated or verified-user `get` and `list` operations on `/heritage_entries` are permitted ONLY where `resource.data.visibility == 'public'` (no PII fields exist in `HeritageEntry`).
4. Creating a document requires `request.auth != null`, `request.auth.token.email_verified == true`, `incoming().authorUid == request.auth.uid`, and `incoming().createdAt == request.time && incoming().updatedAt == request.time`.
5. Updating a document requires `request.auth != null`, `request.auth.token.email_verified == true`, `existing().authorUid == request.auth.uid`, immutable `authorUid`, `createdAt`, and `isSeeded`, `incoming().updatedAt == request.time`, and strict `affectedKeys().hasOnly(...)` allowlisting.
6. Deleting a document requires `request.auth != null`, `request.auth.token.email_verified == true`, and `existing().authorUid == request.auth.uid`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/heritage_entries/test_1` with `request.auth == null`.
2. **Unverified Email Create**: Create `/heritage_entries/test_2` with `email_verified: false`.
3. **Identity Spoofing Create**: Create `/heritage_entries/test_3` where `authorUid` != `request.auth.uid`.
4. **Shadow Field Injection**: Create `/heritage_entries/test_4` with extra field `isAdmin: true`.
5. **Invalid Document ID**: Create `/heritage_entries/bad$id` violating `^[a-zA-Z0-9_\-]+$`.
6. **Client Timestamp Forgery**: Create `/heritage_entries/test_5` with client-supplied `createdAt` != `request.time`.
7. **Empty or Oversized Array**: Create `/heritage_entries/test_6` with `materialsOrSteps: []` or 25 elements.
8. **String Length Exhaustion**: Create `/heritage_entries/test_7` with `title` exceeding 160 characters.
9. **Invalid Category Enum**: Create `/heritage_entries/test_8` with `category: "Crypto"`.
10. **Cross-User Update**: Update `/heritage_entries/seed_1` as a different UID.
11. **Immutable Field Mutation**: Update `authorUid` or `createdAt` as the owner.
12. **Blanket List With Private Visibility**: Attempt to list or create a doc with `visibility: "private"`.
