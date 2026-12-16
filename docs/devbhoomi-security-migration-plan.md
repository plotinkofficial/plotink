# Devbhoomi security correction — isolated branch plan

Date: 2026-12-16
Last branch review: Firestore Emulator Rules suite executed locally by the owner on 2026-12-16; 11 passed, 0 failed.
Target branch: `security-correction-devbhoomi-2026-12-16`
Production status: NOT deployed. No Firebase Rules or live documents changed.

## Non-negotiable safety conditions
- Keep `main` and the live site unchanged until the owner separately approves a reviewed release.
- Do not apply the full target Rules draft before data migration is complete. The Admin migration tool first needs a narrowly scoped, separately reviewed Rules change granting Admin-only access to `rentStayPrivate`; that staged change must preserve the current `rentStayListings` public-read behavior and pending/inactive submission path. Never deploy the full draft as a shortcut.
- Preserve every existing Firestore document ID, Rent/Stay counter ID and counter value.
- Preserve the current Advertisement approval workflow: Pending / Approved / Rejected, Active on/off, display order.
- Keep the current single-admin login working during this phase.
- Never expose owner/dealer phone or contact name in public listing documents or public UI.
- Public enquiry routes use the agency contact only; a click must not be recorded as a completed call/message.
- Firebase Spark/free-compatible design only. No paid service or paid plan dependency.

## Current schema facts supplied by the owner
### properties (8 documents)
The collection currently has inconsistent legacy fields:
- `status` has mixed values/meaning: `approved`, `Available`, `Sold`.
- `desc` and `description` both occur.
- `timestamp` and `createdAt` both occur.
- Image fields vary: `image`, `imageUrl`, `link`, `propertyLink`.
- Normal property documents do not yet consistently contain `approvalStatus`, `active`, or `availability`.
- One document is titled `STAY Requirement`, contains contact information in `desc`, and must not be automatically treated as a normal available property.

### advertisements
Two documents have been described. Both use `approvalStatus` and `active`; keep the existing moderation and display-order behavior. Owner has not yet confirmed that these are every document in the collection.

### rentStayListings / rentStayCounters
Four public listing documents have been described. The listing documents contain `contactName` and `phone`, which are private fields and must be moved to a separate admin-only collection before public reads are restricted.
Existing counter documents are `rent` and `stay`; current values are rent=20 and stay=2. Do not reset or recreate them.

## Required migration order
1. Export/backup all relevant collections and record document counts and IDs.
2. Reconcile every property document, especially the STAY Requirement record. Do not infer availability from the legacy `status` field alone.
3. Add normalized fields to existing property documents while retaining legacy fields:
   - `approvalStatus`: pending | approved | rejected
   - `active`: boolean
   - `availability`: available | sold | rented | unavailable
   - `listingPurpose`: sale | rent | stay (where applicable)
   - retain title/type/location/price/area/description/imageUrl/featured/createdAt/updatedAt
4. DONE ON THIS BRANCH: public property query now requests only approved + active + available records; UI eligibility repeats the same checks. The public query is aligned with the target Rules. Do not rely on browser-side filtering as a security boundary.
5. DONE ON THIS BRANCH: Admin Property Add/Edit writes normalized approval/active/availability fields, retains legacy `status` for compatibility, and blocks Active=ON unless Approved + Available. Legacy records default to Pending and Inactive when opened for editing; the admin must review and deliberately change their state.
6. Before running the Admin migration in production, separately review and approve a minimal staged Rules change that allows only Admin read/write access to `rentStayPrivate`. Keep the existing Rent/Stay public read behavior unchanged during this stage; do not deploy the complete `firestore.rules.draft` yet. The Admin migration cannot run until this collection permission exists.
7. DONE ON THIS BRANCH: Admin loads `rentStayPrivate` separately and merges it only in the authenticated Admin view. The “Move Old Contacts to Private” action copies each legacy contact into a private document keyed by the SAME listing document ID, then removes the public `contactName` and `phone` fields in a per-document transaction. It preserves listing IDs and counters and reports moved/already-private/skipped counts.
8. DONE ON THIS BRANCH: Admin approval writes the private contact first and removes the public contact fields in the same transaction before setting the listing approved/active. Turning Active ON also requires a private contact record and removes any legacy public contact fields. Admin edits update the private document; deleting a listing also deletes its private contact document. Additional hardening: the Active toggle now checks `approvalStatus === approved` inside the Firestore transaction itself, rather than relying only on the visible UI button. A matching Emulator regression test has been added and is awaiting local execution.
9. DONE ON THIS BRANCH: Public Rent/Stay WhatsApp enquiry links route to agency number 8586854328 and do not read `x.phone` from listing data.
10. The public submission currently creates only Pending + Inactive Rent/Stay documents; the contact fields remain on that inaccessible pending document until Admin approval/migration. The draft Rules validate these fields on create and allow only Admin to read pending documents. Public reads are limited to Approved + Active. Do not enable these Rules until Emulator tests confirm this behavior and every currently Approved + Active legacy listing has been migrated.
11. Wire Quick Enquiry / property enquiry actions to a validated `customer_leads` create flow. Record click events as `whatsapp_clicked` / `call_clicked`, not message received / call connected.
12. Validate public forms and Worker endpoints against size, content type, image signature, Turnstile, rate and origin checks. Do not put Cloudinary secrets in browser code.
13. DONE ON THIS BRANCH: Added a local-only Firestore Emulator test harness (`firebase.emulator.json`, `tests/firestore.rules.test.mjs`, `package.json`) and a run guide. The owner ran it locally on 2026-12-16 using project ID `demo-devbhoomi-security`: 11 tests passed, 0 failed. This is Emulator evidence only, not a live Rules or data-migration result.
14. DONE: Owner ran the Emulator suite successfully (11 passed, 0 failed). NEXT: separately test the actual Admin UI migration transactions with sanitized fixtures and reconcile listing IDs/counts; the synthetic migration test is not an end-to-end UI test.
15. Only after the migrated data and all client queries are ready, review and test Firestore Rules in a Firebase Emulator or isolated test project.
16. Deploy Rules and website only after a separate, explicit production approval and a verified rollback backup.
## Proposed normalized document shape
Property public document:
- `title`, `type`, `location`, `price`
- `area`, `description`, `imageUrl`, `featured`
- `approvalStatus`, `active`, `availability`, `listingPurpose`
- `createdAt`, `updatedAt`
- optional legacy fields retained temporarily during migration

Rent/Stay public document:
- `listingId`, `category`, `title`, `location`, `price`, `details`, `imageUrl`
- `approvalStatus`, `active`, `createdAt`, `updatedAt`, review metadata
- NO `contactName` or `phone`

Rent/Stay private document (admin only, same document ID):
- `contactName`, `phone`, `listingId`, `createdAt`, `updatedAt`

Customer lead:
- `enquiryId`, `name`, `mobile`, `propertyId`, `propertyTitle`
- `source`, `status`, `remarks`, `createdAt`
- Public create only after strict field/type/length validation; admin read/update.

## Acceptance gates
- No old property document disappears merely because a new field is absent.
- The STAY Requirement document is held for manual classification.
- All 8 property IDs remain unchanged.
- All existing Rent/Stay listing IDs remain unchanged.
- Rent and Stay counters remain 20 and 2 respectively unless owner later authorizes a legitimate new listing increment.
- Public users cannot read pending/rejected/inactive property records or private contact documents.
- Public users cannot write approval fields or set a listing to active/approved.
- Advertisement moderation and ordering behave exactly as before.
- Admin can still add/edit/delete properties and moderate Ads and Rent/Stay.
- Enquiry records are created once per intentional action and status reflects only the action actually observed.
- No production change is made as part of branch preparation.

## Test status
The owner executed `npm run test:rules` locally on 2026-12-16 against the Firestore Emulator project `demo-devbhoomi-security`: 11 passed, 0 failed, 0 skipped; command exited with code 0. The suite tests the draft Rules and sanitized fixtures only. It does NOT prove that live Firebase Rules are deployed, live records are migrated, or the browser Admin UI has been exercised. Admin UI migration, full inventory reconciliation, Worker security, public forms, and mobile browser checks remain NOT RUN.
