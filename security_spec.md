# BriefReady — Firestore Security Spec (Phase 0)

## 1. Data Invariants
1. **Brief Ownership:** Every `/briefs/{briefId}` document belongs to one verified authenticated user (`ownerId == request.auth.uid && request.auth.token.email_verified == true`). Non-owners cannot `get`, `list`, `create`, `update`, or `delete` it.
2. **Timeline Master Gate:** Every `/briefs/{briefId}/timeline/{eventId}` event requires an existing parent `/briefs/{briefId}` whose `ownerId == request.auth.uid`. `briefId` and `ownerId` are immutable.
3. **Zero-PII Public Links:** `/qaShares/{shareId}` and `/signoffs/{receiptId}` never store emails, phones, or addresses. `list` queries are strictly restricted to the owning freelancer (`resource.data.ownerId == request.auth.uid`). Public `get` requires an unguessable ID (`size() >= 16`, alphanumeric/`_`/`-`).
4. **Terminal State Locking:**
   - `/qaShares/{shareId}` transitions strictly once from `status: "open"` → `status: "submitted"` with `submittedAt == request.time`. Once submitted, clients cannot edit or re-submit answers.
   - `/signoffs/{receiptId}` transitions strictly once from `status: "pending"` → `status: "confirmed"` with `clientSignedName.size() >= 2` and `confirmedAt == request.time`. Once confirmed, receipts are permanently locked against edits.
5. **Server Timestamps & Strict Keys:** `createdAt`, `updatedAt`, `submittedAt`, and `confirmedAt` must equal `request.time`. All create/update operations reject shadow/ghost keys via `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)`.

## 2. "Dirty Dozen" Attack Payloads (Must All Be Denied)
1. **Identity Spoofing on Brief Create:** `{ ownerId: "victim-uid", title: "Hack", ... }`
2. **Unverified Email Token Write:** Authenticated user with `email_verified: false` creating `/briefs/b1`.
3. **Blanket List Scrape on Briefs:** Query `/briefs` without `where("ownerId", "==", uid)`.
4. **Shadow Field Injection on Brief Update:** Updating `/briefs/b1` with extra key `{ isAdmin: true }`.
5. **Orphaned Timeline Event:** Creating `/briefs/nonexistent/timeline/e1`.
6. **Cross-Tenant Timeline Read:** Reading `/briefs/victimBrief/timeline/e1` as attacker.
7. **Forged Timestamp:** Creating `/briefs/b1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **ID Poisoning:** Reading `/qaShares/short` (`size < 16`) or `/briefs/a$b!c`.
9. **Public List Scrape on Q&A Shares:** Unauthenticated `list` query on `/qaShares`.
10. **Double-Submit / Overwrite on Q&A Share:** Updating `/qaShares/{id}` when `status` is already `"submitted"`.
11. **Tampering with Deliverables During Sign-Off:** Client `update` on `/signoffs/{id}` modifying `deliverables` or `exclusions`.
12. **Blank Signature / Re-Signing Receipt:** Client `update` on `/signoffs/{id}` with `clientSignedName: ""` or after `status == "confirmed"`.

## 3. Verification Matrix
All 12 attack payloads are enforced directly by `firestore.rules` boolean expressions and validated with `@firebase/eslint-plugin-security-rules`.
