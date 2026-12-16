# Devbhoomi security regression test matrix

Status legend: NOT RUN = no execution evidence yet; PASS = executed and passed; FAIL = executed and failed; BLOCKED = cannot execute without a configured isolated test environment.

| ID | Area | Test | Expected result | Status |
|---|---|---|---|---|
| P-01 | Properties | Approved + active + available document | Public query returns it | NOT RUN |
| P-02 | Properties | Pending document | Public user cannot read it | NOT RUN |
| P-03 | Properties | Rejected document | Public user cannot read it | NOT RUN |
| P-04 | Properties | Inactive document | Public user cannot read it | NOT RUN |
| P-05 | Properties | Sold/rented/unavailable document | Public user cannot read it as available inventory | NOT RUN |
| P-06 | Properties | Admin reads all states | Admin can read all | NOT RUN |
| P-07 | Migration | Verify all 8 legacy property IDs before/after | Same IDs and document count | NOT RUN |
| P-08 | Migration | STAY Requirement legacy document | Held for manual classification; not auto-published | NOT RUN |
| P-09 | Admin | Add/edit property | Writes normalized approval/active/availability fields | NOT RUN |
| A-01 | Ads | Approved + active | Publicly visible | NOT RUN |
| A-02 | Ads | Pending / rejected / inactive | Not publicly visible | NOT RUN |
| A-03 | Ads | Admin approval/rejection and Active toggle | Existing workflow and order remain functional | NOT RUN |
| R-01 | Rent/Stay | Approved + active listing | Public listing visible | NOT RUN |
| R-02 | Rent/Stay | Pending/inactive listing | Not publicly visible | NOT RUN |
| R-03 | Privacy | Public listing document | No contactName or owner phone field | NOT RUN |
| R-04 | Privacy | Public reads rentStayPrivate | Permission denied | NOT RUN |
| R-05 | Migration | Move owner contact to private doc | Same listing ID; values match before source removal | NOT RUN |
| R-06 | Counters | Read existing rent/stay counter docs | Values remain rent=20 and stay=2 | NOT RUN |
| R-07 | Admin | Approve/reject/activate/edit/delete | Admin workflow works | NOT RUN |
| R-08 | Privacy | Admin migration button | Copies contacts to same-ID private docs and deletes public fields; reports skipped records | NOT RUN |
| R-09 | Privacy | Approve pending listing | Private write and public-field deletion occur before approved/active state in one transaction | NOT RUN |
| R-10 | Privacy | Turn Active ON | Refuses activation without private contact; removes any legacy public contact fields | NOT RUN |
| R-11 | Privacy | Admin edit/delete | Edit writes private contact only; delete removes private record too | NOT RUN |
| R-12 | Public UI | Rent/Stay WhatsApp enquiry | Always routes to agency number 8586854328, never provider number | NOT RUN |
| E-01 | Leads | Valid public lead | One record created with expected source/status | NOT RUN |
| E-02 | Leads | Invalid/extra fields or malformed mobile | Rejected by Rules | NOT RUN |
| E-03 | Leads | Anonymous read | Permission denied | NOT RUN |
| E-04 | Leads | Click event | Records click only; never claims message/call connected | NOT RUN |
| W-01 | Worker | Oversized body / file | Rejected before upload | NOT RUN |
| W-02 | Worker | Wrong MIME or invalid image signature | Rejected | NOT RUN |
| W-03 | Worker | Invalid/missing Turnstile | Rejected | NOT RUN |
| W-04 | Worker | Invalid Firebase admin token | Rejected | NOT RUN |
| W-05 | Worker | Disallowed Origin / method | Rejected with correct CORS behavior | NOT RUN |
| UX-01 | Forms | Double-click submit | Only one in-flight submission | NOT RUN |
| UX-02 | Forms | Successful submission | Shows “Submit successful! We will connect with you soon.” | NOT RUN |
| UX-03 | Public UI | Mobile property and Rent/Stay cards | Readable, correct enquiry destination | NOT RUN |

## Branch-level source checks (executed 2026-12-16)
| ID | Check | Result |
|---|---|---|
| C-01 | Public property query contains approvalStatus=approved, active=true and availability=available | PASS |
| C-02 | Public UI rejects records without all three normalized fields; no legacy public fallback | PASS |
| C-03 | Admin blocks Active=ON unless Approved + Available | PASS |
| C-04 | Admin writes normalized fields and retains legacy status compatibility | PASS |
| C-05 | Property card and detail image resolve image or imageUrl | PASS |
| C-06 | Firestore where/query imports are present | PASS |
| C-07 | Public Rent/Stay enquiry link uses agency number and does not read listing phone | PASS (source inspection) |
| C-08 | Admin Rent/Stay migration writes same-ID private docs and deletes public contact fields | PASS (source inspection) |
| C-09 | Admin approval/activation paths enforce private contact before public visibility | PASS (source inspection; runtime NOT RUN) |
| C-10 | Rent/Stay Active toggle independently enforces Approved state inside the Firestore transaction | PASS (source inspection) |

These are source-text checks only. They do not prove JavaScript runtime behavior, Firestore transaction execution, Rules correctness, migration completeness, or preservation of live data. The new Rent/Stay migration and Admin actions still require Emulator testing.

| EM-01 | Emulator | Rent/Stay private contact access | Anonymous denied; Admin allowed | PASS |
| EM-02 | Emulator | Public Rent/Stay submission | Valid Pending + Inactive succeeds; Active/bad phone/extra field fails | PASS |
| EM-03 | Emulator | Rent/Stay visibility | Pending/rejected/inactive denied publicly; approved + active allowed | PASS |
| EM-04 | Emulator | Rent/Stay mutation | Public update denied; Admin update allowed | PASS |
| EM-05 | Emulator | Property visibility | Only approved + active + available readable publicly | PASS |
| EM-06 | Emulator | Advertisement visibility | Only approved + active readable publicly | PASS |
| EM-07 | Emulator | Counters | Public denied; Admin reads rent=20 and stay=2 in emulator fixtures | PASS |
| EM-08 | Emulator | Customer leads | Valid anonymous create allowed; invalid phone and public read denied | PASS |
| EM-09 | Emulator | Pending property submission | Valid phone accepted; invalid phone rejected | PASS |
| EM-10 | Emulator | Synthetic Admin contact migration transaction | Same-ID private contact migration, private-record precedence, invalid record skipped without deletion, counters unchanged | PASS |
| EM-11 | Emulator | Admin activation transaction | Rejects non-approved activation, requires valid private contact, removes public contacts on activation, supports deactivation | NOT RUN |

## Required test setup
- Local test harness added: `package.json`, `firebase.emulator.json`, `tests/firestore.rules.test.mjs`, and `docs/local-firestore-emulator-tests.md`.
- Run `npm install` then `npm run test:rules` from the repository root. The script starts only the local Firestore Emulator with project ID `demo-devbhoomi-security`.
- Owner executed `npm run test:rules` locally on 2026-12-16 against `demo-devbhoomi-security`: 11 passed, 0 failed, 0 skipped (4.89 seconds). EM-01 to EM-10 are PASS for the sanitized Emulator suite only. This does not mark Admin UI, live data, Worker, form, or mobile tests as passed.
- Firebase Emulator Suite or a separate disposable Firebase project.
- Sanitized fixtures representing all 8 property records, all Ads records, 4 Rent/Stay records and both counters.
- No production credentials, live data writes or live Rules deployment.
- Worker endpoint tests must use test secrets and a test Cloudinary destination.
- Record actual command, environment, result and date for each PASS. Do not mark a test PASS based only on code inspection.

## Release gate
No production release until every applicable test is executed, failures are fixed, migration counts/IDs reconcile, and the owner separately approves deployment.
