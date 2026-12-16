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

**Execution status:** The owner ran the latest branch suite locally on 2026-12-16. Result: `# tests 11`, `# pass 11`, `# fail 0`, `# skipped 0`; script exited successfully (code 0), in approximately 4.89 seconds. The run used the demo project ID `demo-devbhoomi-security`. This verifies the 11 automated Emulator tests only; it does not execute the browser Admin UI or touch live Firebase data.

## What is covered
- Public Rent/Stay submissions are restricted to valid Pending + Inactive records.
- Pending Rent/Stay documents are not publicly readable.
- Approved + Active Rent/Stay documents are publicly readable.
- `rentStayPrivate` is Admin-only.
- Public property visibility requires Approved + Active + Available.
- Ads require Approved + Active for public reads.
- Rent/Stay counters are Admin-only and seeded only inside the emulator.
- A sanitized Admin-context transaction test covers migration of legacy public contacts to `rentStayPrivate`, already-private records, invalid records being skipped without deletion, private-record precedence when both copies exist, and unchanged counter values.
- Validated lead creation and pending property submission rules.

The Admin UID in the draft rules is the literal test placeholder `ADMIN_UID_PLACEHOLDER`. It is not a production UID and must never be deployed.

## Safety boundary
- `firestore.rules.draft` remains a draft; `firebase.json` is unchanged.
- Do not run `firebase deploy`.
- Do not replace the placeholder with a live Admin UID in this test setup.
- No live documents, counters, Rules, Hosting, Worker, or Cloudinary assets are changed.
- The tests use sanitized synthetic fixtures, not the user's real records.

## Known test scope limits
The migration test exercises the equivalent Firestore transaction pattern with synthetic emulator fixtures; it does not click or execute the actual browser Admin migration button. Full Admin UI behavior, real-record reconciliation, Worker security, and mobile browser checks remain separate release gates.
