# Fuseword Firestore Security Specification

## 1. Data Invariants
- Every document in `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
- No PII (email, password, phone) is stored in `/users/{userId}`; email and password credentials remain exclusively in Firebase Authentication.
- Every document in `/feedback/{feedbackId}` belongs to the creating verified user (`uid == request.auth.uid`) and is readable ONLY by that author or the designated verified admin (`request.auth.token.email == 'sasivan177@gmail.com' && request.auth.token.email_verified == true`).
- `uid`, `authorEmail`, `category`, `message`, and `createdAt` are immutable after feedback creation. Regular users cannot set `status` to anything other than `'open'` or write non-empty `adminNote`.
- Only the verified admin (`sasivan177@gmail.com`) can list all feedback, update `status` (`'open' | 'reviewed' | 'resolved'`) and `adminNote`, or delete feedback documents.
- All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
- All writes require an authenticated, verified account (`request.auth != null && request.auth.token.email_verified == true`).
- `list` queries on `/users` are denied completely so user profiles cannot be scraped or enumerated.
- Every document in `/usernames/{usernameId}` reserves one case-insensitive username (`usernameLower`) exclusively for `uid == request.auth.uid`, contains zero PII, denies `list` completely (no collection scraping), allows direct `get` only by exact hash ID `u_<sha256>`, and rejects writes from unverified or non-owning users.
- All string fields enforce exact min/max length bounds matching `firebase-blueprint.json`.
- Score and match stat fields are non-negative bounded integers and monotonically non-decreasing during match-stat updates.

## 2. The Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/alice` or `GET /feedback/f1` with `auth = null`.
2. **Cross-user read**: `GET /users/bob` or `GET /feedback/bobsFeedback` as non-admin `auth.uid = "alice"`.
3. **Collection list scrape**: `LIST /users`, `LIST /usernames`, or `LIST /feedback` without owner filter as non-admin.
4. **Unverified email create**: `CREATE /users/alice`, `CREATE /usernames/u_123`, or `CREATE /feedback/f1` with `email_verified = false`.
5. **Identity spoofing on create**: `CREATE /users/alice` with `uid: "bob"`, `CREATE /usernames/u_123` with `uid: "bob"`, or `CREATE /feedback/f1` with `uid: "bob"` / spoofed `authorEmail`.
6. **Shadow/ghost field injection**: `CREATE /users/alice`, `/usernames/u_123`, or `/feedback/f1` including `isAdmin: true` or `role: "superadmin"`.
7. **ID poisoning**: `CREATE /users/../../admin`, `/usernames/../../x`, `/feedback/../../x`, or >128-char document ID.
8. **String overflow**: `UPDATE /users/alice` or `/usernames/u_123` with 500-char `displayName`, or `CREATE /feedback/f1` with 5000-char `message`.
9. **Client timestamp forgery**: `CREATE /users/alice`, `/usernames/u_123`, or `/feedback/f1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Immutable field tampering**: `UPDATE /users/alice` modifying `uid`/`createdAt`, `UPDATE /usernames/u_123` modifying `uid`/`usernameLower`/`createdAt`, or `UPDATE /feedback/f1` modifying `uid`/`message`/`createdAt`.
11. **Privilege escalation / hijacking**: Non-admin user updating/deleting any `/feedback/{id}`, or another user overwriting/deleting someone else's `/usernames/{id}` claim.
12. **Unbounded score inflation**: `UPDATE /users/alice` setting `bestScore: 99999999999` or negative integers exceeding upper bounds.

## 3. Red Team Audit Summary
- **Shadow Update Test**: Blocked by `data.keys().hasAll(...) && data.keys().hasOnly(...)` on create and `incoming().diff(existing()).affectedKeys().hasOnly(...)` on every update branch.
- **Email Spoofing Test**: Both `isVerifiedUser()` and `isAdmin()` enforce `request.auth.token.email_verified == true`, and `CREATE /feedback` checks `incoming().authorEmail == request.auth.token.email`.
- **PII Blanket Test**: `/users` and `/usernames` store no PII (`list` denied); `/feedback` restricts `get` and `list` strictly to document owner (`uid == request.auth.uid`) or verified admin (`sasivan177@gmail.com`).
- **Query Trust Test**: Non-admin queries on `/feedback` can only pass `allow list` when filtered by `where('uid', '==', auth.uid)`.
- **Value Poisoning Test**: `isValidUserProfile`, `isValidFeedback`, and `isValidUsernameClaim` wrap every `create` and `update` rule before checking action-specific `affectedKeys()`.
