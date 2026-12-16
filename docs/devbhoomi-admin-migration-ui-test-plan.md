# Devbhoomi Admin Rent/Stay Migration UI Test Plan

Status: prepared on the isolated security-correction branch; NOT executed against the live Firebase project.

## Scope
Validate the Admin dashboard flow that moves Rent/Stay owner contacts from `rentStayListings/{listingId}` to the Admin-only `rentStayPrivate/{listingId}` collection, and the approval/activation transactions that depend on that private record.

The existing 11 passing Firestore Emulator tests validate the Rules draft and a synthetic transaction pattern. They do not execute the browser Admin UI, Firebase Authentication state listener, actual button handlers, or production Worker.

## Preconditions for any UI test
1. Use a disposable Firebase Emulator/test project only, with sanitized fixture data.
2. Configure a local test copy of Admin to point to the emulator project. Do not change the production `admin.html` Firebase configuration for this test.
3. Seed a dedicated test Admin identity and matching Admin UID in the emulator Rules.
4. Seed test records with stable document IDs and record their before-state. Do not use live owner names or phone numbers.
5. Confirm the emulator/test project has the staged `rentStayPrivate` Admin permissions. The migration cannot run before those permissions exist.

## UI test matrix

| Case | Fixture | Expected result |
|---|---|---|
| Legacy valid contact | Public listing has valid name + 10–15 digit phone; no private doc | Private doc created with same document ID; public contactName/phone removed; listing ID unchanged |
| Already private | Valid private doc; no public contact | No duplicate/overwrite; counted as already private |
| Private wins conflict | Valid private doc and public contact both exist | Existing private contact retained; public contact fields removed |
| Invalid public contact | Missing name or invalid phone; no valid private doc | Counted as skipped; public record unchanged for manual correction |
| Invalid private + valid public | Private doc invalid; public contact valid | Private doc repaired from public data; public contact fields removed |
| Missing listing | Listing deleted after list load | Counted as skipped; migration continues safely |
| Mid-run permission/network failure | Force transaction failure on a later record | Migration stops; earlier committed records remain migrated; refresh before retry |
| Approve legacy listing | Valid public contact, no private doc | Private doc created and public contact removed in same transaction; approval and active state set |
| Approve with valid private | Valid private contact exists | Existing private contact retained; public fields removed; listing approved |
| Activate without contact | Neither valid private nor valid public contact | Activation refused; listing remains inactive |
| Deactivate | Approved active listing | Active becomes false; private contact remains |
| Edit contact | Edit an existing listing's owner details | Private contact updated; public contact fields stay absent |
| Delete listing | Listing and private doc exist | Both documents deleted; counter is not decremented or reused |

## Mandatory reconciliation after migration
- Compare the complete listing document ID inventory before and after.
- Confirm every listing requiring a contact has a valid private contact at the same document ID.
- Confirm no `contactName` or `phone` remains in any public listing document.
- Record moved / already private / skipped counts and investigate every skipped record.
- Confirm Rent and Stay counters have not changed.
- Confirm public enquiry links use the agency number and never read owner phone from public listing data.

## Code-review observations
- The current Admin loader reads the Rent/Stay listing collection and the private collection separately, then merges private contacts only in the authenticated Admin UI.
- The migration processes the cached listing snapshot sequentially. A partial failure can leave earlier records committed; the UI correctly reports that the list must be refreshed and checked before retrying.
- A record with invalid/missing public contact and no valid private contact is skipped, not repaired. Do not tighten public reads while any required listing remains in this state.
- The existing migration Emulator test is a synthetic transaction test, not an end-to-end test of the Admin button or browser workflow.
- The Admin page's client-side UID check is a UI gate only. Firestore Rules must independently enforce Admin-only access; never rely on the HTML check as the security boundary.

## Release gate
No live migration, Rules deployment, website deployment, merge, or production data change is authorized by this plan. Those require separate explicit approval after sanitized UI testing, full data inventory, backup, and final Rules review.
