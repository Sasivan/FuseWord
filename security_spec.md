# Fuseword Firestore Security Specification

## 1. Data Invariants
- Every document in `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
- No PII (email, password, phone) is stored in `/users/{userId}` or `/publicProfiles/{userId}`; email and password credentials remain exclusively in Firebase Authentication.
- Every document in `/publicProfiles/{userId}` stores ONLY public-safe gameplay attributes (`displayName`, `displayNameLower`, `avatarId`, `bio`, `favoriteMode`, stats, `isPublic: true`) and can only be written by `request.auth.uid == userId` (verified account). Reads require `isSignedIn() && resource.data.isPublic == true`.
- Every document in `/friendRequests/{requestId}` is readable ONLY by `fromUid` or `toUid`, created ONLY by verified `fromUid == request.auth.uid` targeting an existing `/publicProfiles/{toUid}` (never self), and updated ONLY by `toUid` transitioning `status` from `'pending'` to `'accepted'` or `'declined'`.
- Every document in `/friendships/{friendshipId}` (`{userA}__{userB}` with `userA < userB`) is readable/deletable ONLY by `userA` or `userB`, and created ONLY atomically (`getAfter`) when `toUid == request.auth.uid` accepts a pending `/friendRequests/{requestId}`!
- Every document in `/lobbyInvites/{inviteId}` is readable ONLY by `fromUid` or `toUid`, created ONLY by verified `fromUid == request.auth.uid` targeting an existing `/publicProfiles/{toUid}`, and updated ONLY by `toUid` from `'pending'` to `'accepted'` or `'declined'`.
- Every document in `/feedback/{feedbackId}` belongs to the creating verified user (`uid == request.auth.uid`) and is readable ONLY by that author or the designated verified admin (`request.auth.token.email == 'sasivan177@gmail.com' && request.auth.token.email_verified == true`).
- All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
- All writes require an authenticated, verified account (`request.auth != null && request.auth.token.email_verified == true`).
- `list` queries on `/users` and `/usernames` are denied completely so user records cannot be scraped.

## 2. The Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/alice`, `GET /publicProfiles/alice`, `GET /friendRequests/r1`, or `GET /feedback/f1` with `auth = null`.
2. **Cross-user read**: `GET /users/bob`, `GET /friendRequests/bobToCarol`, `GET /lobbyInvites/bobToCarol`, or `GET /feedback/bobsFeedback` as non-admin `auth.uid = "alice"`.
3. **Collection list scrape**: `LIST /users`, `LIST /usernames`, or unfiltered `LIST /friendRequests` / `LIST /friendships` / `LIST /lobbyInvites` / `LIST /feedback`.
4. **Unverified email create**: `CREATE` on any collection with `email_verified = false`.
5. **Identity spoofing on create**: `CREATE /publicProfiles/bob`, `CREATE /friendRequests/r1` with `fromUid: "bob"`, or `CREATE /lobbyInvites/i1` with `fromUid: "bob"`.
6. **Shadow/ghost field injection**: `CREATE` or `UPDATE` on any collection including `isAdmin: true`, `role: "superadmin"`, or `email: "leak@x.com"`.
7. **ID poisoning**: Document IDs containing `/`, `..`, spaces, or length > 128 chars.
8. **String overflow**: 500-char `displayName` or `bio` > 160 chars or `roomCode` > 16 chars.
9. **Client timestamp forgery**: `createdAt` or `updatedAt` set to a fixed timestamp instead of `request.time`.
10. **Immutable field tampering**: Changing `fromUid`, `toUid`, `userA`, `userB`, `roomCode`, or `createdAt` on update.
11. **Forced friendship without accepted request**: `CREATE /friendships/alice__bob` directly without atomically accepting a pending `friendRequests` document addressed to `request.auth.uid`.
12. **Self-request or non-existent target**: `CREATE /friendRequests` or `/lobbyInvites` with `toUid == request.auth.uid` or targeting a `toUid` not present in `/publicProfiles`.

## 3. Red Team Audit Summary
- **Shadow Update Test**: Blocked by `data.keys().hasAll(...) && data.keys().hasOnly(...)` on create and `incoming().diff(existing()).affectedKeys().hasOnly(...)` on every update branch.
- **Email Spoofing Test**: Both `isVerifiedUser()` and `isAdmin()` enforce `request.auth.token.email_verified == true`.
- **PII Blanket Test**: `/users`, `/publicProfiles`, `/friendRequests`, `/friendships`, `/lobbyInvites`, `/usernames` store zero PII; `/feedback` restricts reads strictly to owner or verified admin.
- **Atomicity Guarantee**: `/friendships` create requires `getAfter(/databases/$(database)/documents/friendRequests/$(incoming().requestId)).data.status == 'accepted'` and recipient identity match.
- **Query Trust Test**: Every `allow list` rule explicitly evaluates `resource.data` against `request.auth.uid` or `resource.data.isPublic == true && isSignedIn()`.
