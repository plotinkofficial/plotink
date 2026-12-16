# Local Firestore Emulator test setup

This test suite is local-only and uses the Firestore Emulator. It does not connect to the live Firebase project.

## Requirements
- Node.js 20 or later
- npm
- Java runtime supported by the Firebase Emulator
- Internet only for the first-time npm package and emulator downloads

## Run
From the repository root:

```bash
npm install
npm run test:rules
```

The command starts only the Firestore Emulator using `firebase.emulator.json`, runs the test suite, and shuts the emulator down. It uses the non-production project ID `demo-devbhoomi-security`.

**Execution status:** The test files and command are prepared on the security branch, but `npm install` and `npm run test:rules` have NOT been run in this session. Do not interpret test preparation or source inspection as a passing test result.

## What is covered
- Public Rent/Stay submissions are restricted to valid Pending + Inactive records.
- Pending Rent/Stay documents are not publicly readable.
- Approved + Active Rent/Stay documents are publicly readable.
- `rentStayPrivate` is Admin-only.
- Public property visibility requires Approved + Active + Available.
- Ads require Approved + Active for public reads.
- Rent/Stay counters are Admin-only and seeded only inside the emulator.
- Validated lead creation and pending property submission rules.

The Admin UID in the draft rules is the literal test placeholder `ADMIN_UID_PLACEHOLDER`. It is not a production UID and must never be deployed.

## Safety boundary
- `firestore.rules.draft` remains a draft; `firebase.json` is unchanged.
- Do not run `firebase deploy`.
- Do not replace the placeholder with a live Admin UID in this test setup.
- No live documents, counters, Rules, Hosting, Worker, or Cloudinary assets are changed.
- The tests use sanitized synthetic fixtures, not the user's real records.

## Known test scope limits
These Rules tests do not execute browser JavaScript or the Admin migration button. They verify Firestore permissions and schema constraints only. Admin UI transaction tests, migration reconciliation, Worker security, and mobile browser checks remain separate release gates.
