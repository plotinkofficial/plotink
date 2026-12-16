import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  runTransaction,
  deleteField,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";

const PROJECT_ID = "demo-devbhoomi-security";
const ADMIN_UID = "ADMIN_UID_PLACEHOLDER";
const NOW = Timestamp.fromDate(new Date("2026-12-16T00:00:00Z"));
let testEnv;

const rentStay = (overrides = {}) => ({
  listingId: "STY-TEST-001",
  category: "stay",
  title: "Test Room",
  location: "Haridwar",
  price: "8500",
  details: "Sanitized emulator fixture",
  imageUrl: "https://example.invalid/test.jpg",
  contactName: "Test Owner",
  phone: "9876543210",
  approvalStatus: "pending",
  active: false,
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides
});

before(async () => {
  const rules = await readFile(new URL("../firestore.rules.draft", import.meta.url), "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { host: "127.0.0.1", port: 8080, rules }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

async function seed(path, id, data) {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), path, id), data);
  });
}

test("Rent/Stay private contacts are Admin-only", async () => {
  await seed("rentStayPrivate", "STY-TEST-001", {
    listingId: "STY-TEST-001", contactName: "Test Owner", phone: "9876543210"
  });
  const publicDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  await assertFails(getDoc(doc(publicDb, "rentStayPrivate", "STY-TEST-001")));
  await assertSucceeds(getDoc(doc(adminDb, "rentStayPrivate", "STY-TEST-001")));
  await assertSucceeds(setDoc(doc(adminDb, "rentStayPrivate", "STY-TEST-002"), {
    listingId: "STY-TEST-002", contactName: "Admin Test", phone: "9876543210"
  }));
});

test("Public Rent/Stay submission can create only valid Pending + Inactive records", async () => {
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(
    doc(publicDb, "rentStayListings", "public-pending-valid"),
    rentStay()
  ));
  await assertFails(setDoc(
    doc(publicDb, "rentStayListings", "public-pending-active"),
    rentStay({ active: true })
  ));
  await assertFails(setDoc(
    doc(publicDb, "rentStayListings", "public-pending-bad-phone"),
    rentStay({ phone: "123" })
  ));
  await assertFails(setDoc(
    doc(publicDb, "rentStayListings", "public-pending-extra-field"),
    rentStay({ ownerSecret: "must not be accepted" })
  ));
});

test("Public users cannot read Pending Rent/Stay listings; Admin can", async () => {
  await seed("rentStayListings", "STY-PENDING", rentStay());
  const publicDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  await assertFails(getDoc(doc(publicDb, "rentStayListings", "STY-PENDING")));
  await assertSucceeds(getDoc(doc(adminDb, "rentStayListings", "STY-PENDING")));
});

test("Public Rent/Stay reads require Approved + Active", async () => {
  await seed("rentStayListings", "STY-PUBLIC", rentStay({
    approvalStatus: "approved", active: true
  }));
  await seed("rentStayListings", "STY-INACTIVE", rentStay({
    approvalStatus: "approved", active: false
  }));
  await seed("rentStayListings", "STY-REJECTED", rentStay({
    approvalStatus: "rejected", active: true
  }));
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(publicDb, "rentStayListings", "STY-PUBLIC")));
  await assertFails(getDoc(doc(publicDb, "rentStayListings", "STY-INACTIVE")));
  await assertFails(getDoc(doc(publicDb, "rentStayListings", "STY-REJECTED")));
});

test("Only Admin can update or delete Rent/Stay listings", async () => {
  await seed("rentStayListings", "STY-EDIT", rentStay({
    approvalStatus: "approved", active: true
  }));
  const publicDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  await assertFails(setDoc(doc(publicDb, "rentStayListings", "STY-EDIT"), rentStay({
    approvalStatus: "approved", active: true
  })));
  await assertSucceeds(setDoc(doc(adminDb, "rentStayListings", "STY-EDIT"), rentStay({
    approvalStatus: "approved", active: true
  })));
});

test("Properties are readable only when Approved + Active + Available", async () => {
  await seed("properties", "P-PUBLIC", {
    approvalStatus: "approved", active: true, availability: "available"
  });
  await seed("properties", "P-PENDING", {
    approvalStatus: "pending", active: false, availability: "available"
  });
  await seed("properties", "P-SOLD", {
    approvalStatus: "approved", active: true, availability: "sold"
  });
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(publicDb, "properties", "P-PUBLIC")));
  await assertFails(getDoc(doc(publicDb, "properties", "P-PENDING")));
  await assertFails(getDoc(doc(publicDb, "properties", "P-SOLD")));
});

test("Ads are public only when Approved + Active", async () => {
  await seed("advertisements", "AD-PUBLIC", { approvalStatus: "approved", active: true });
  await seed("advertisements", "AD-HIDDEN", { approvalStatus: "approved", active: false });
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(publicDb, "advertisements", "AD-PUBLIC")));
  await assertFails(getDoc(doc(publicDb, "advertisements", "AD-HIDDEN")));
});

test("Rent/Stay counters are Admin-only and test does not mutate existing counter values", async () => {
  await seed("rentStayCounters", "rent", { lastNumber: 20 });
  await seed("rentStayCounters", "stay", { lastNumber: 2 });
  const publicDb = testEnv.unauthenticatedContext().firestore();
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  await assertFails(getDoc(doc(publicDb, "rentStayCounters", "rent")));
  const rent = await assertSucceeds(getDoc(doc(adminDb, "rentStayCounters", "rent")));
  const stay = await assertSucceeds(getDoc(doc(adminDb, "rentStayCounters", "stay")));
  assert.equal(rent.data().lastNumber, 20);
  assert.equal(stay.data().lastNumber, 2);
});

test("Customer leads allow validated anonymous creates but deny public reads", async () => {
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(publicDb, "customer_leads", "LEAD-VALID"), {
    enquiryId: "LEAD-VALID", name: "Test User", mobile: "9876543210",
    source: "whatsapp_clicked", status: "whatsapp_clicked", createdAt: NOW
  }));
  await assertFails(setDoc(doc(publicDb, "customer_leads", "LEAD-BAD"), {
    enquiryId: "LEAD-BAD", name: "Test User", mobile: "123",
    source: "whatsapp_clicked", status: "whatsapp_clicked", createdAt: NOW
  }));
  await assertFails(getDoc(doc(publicDb, "customer_leads", "LEAD-VALID")));
});

test("Pending property submissions validate required fields and phone format", async () => {
  const publicDb = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(publicDb, "pending_properties", "PENDING-VALID"), {
    title: "Test Property", type: "House", location: "Haridwar",
    price: "1000000", contactName: "Test User", phone: "9876543210",
    createdAt: NOW
  }));
  await assertFails(setDoc(doc(publicDb, "pending_properties", "PENDING-BAD"), {
    title: "Test Property", type: "House", location: "Haridwar",
    price: "1000000", contactName: "Test User", phone: "123", createdAt: NOW
  }));
});


test("Admin Rent/Stay contact migration preserves private data, removes public contacts, skips invalid data, and keeps counters unchanged", async () => {
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  const alreadyPrivateListing = rentStay({ listingId: "STY-0003", category: "stay" });
  delete alreadyPrivateListing.contactName;
  delete alreadyPrivateListing.phone;
  const fixtures = [
    ["legacy-public", rentStay({ listingId: "RNT-0021", category: "rent" })],
    ["already-private", alreadyPrivateListing],
    ["invalid-public", rentStay({ listingId: "RNT-0022", category: "rent", phone: "123" })],
    ["private-wins", rentStay({ listingId: "STY-0004", category: "stay", contactName: "Legacy Public Name", phone: "9999999999" })]
  ];

  for (const [id, data] of fixtures) await seed("rentStayListings", id, data);
  await seed("rentStayPrivate", "already-private", {
    listingId: "STY-0003", contactName: "Private Owner", phone: "9876543211"
  });
  await seed("rentStayPrivate", "private-wins", {
    listingId: "STY-0004", contactName: "Existing Private Owner", phone: "9876543212"
  });
  await seed("rentStayCounters", "rent", { lastNumber: 20 });
  await seed("rentStayCounters", "stay", { lastNumber: 2 });

  async function migrateOne(id) {
    return runTransaction(adminDb, async transaction => {
      const listingRef = doc(adminDb, "rentStayListings", id);
      const privateRef = doc(adminDb, "rentStayPrivate", id);
      const listingSnap = await transaction.get(listingRef);
      const privateSnap = await transaction.get(privateRef);
      if (!listingSnap.exists()) return "skipped";

      const data = listingSnap.data();
      const hasPublicContact = !!(data.contactName || data.phone);
      const existingPrivate = privateSnap.exists() ? privateSnap.data() : {};
      const existingName = String(existingPrivate.contactName || "").trim();
      const existingPhone = String(existingPrivate.phone || "").replace(/\\D/g, "");
      const validPrivate = !!existingName && existingPhone.length >= 10 && existingPhone.length <= 15;

      if (!hasPublicContact && validPrivate) return "already";

      if (!validPrivate) {
        const contactName = String(data.contactName || "").trim();
        const phone = String(data.phone || "").replace(/\\D/g, "");
        if (!contactName || phone.length < 10 || phone.length > 15) return "skipped";
        transaction.set(privateRef, {
          listingId: data.listingId || "",
          contactName,
          phone,
          createdAt: existingPrivate.createdAt || data.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (hasPublicContact) {
        transaction.set(privateRef, { listingId: data.listingId || "", updatedAt: serverTimestamp() }, { merge: true });
      }

      if (hasPublicContact) {
        transaction.update(listingRef, {
          contactName: deleteField(),
          phone: deleteField(),
          updatedAt: serverTimestamp()
        });
      }
      return hasPublicContact ? "moved" : "already";
    });
  }

  assert.equal(await migrateOne("legacy-public"), "moved");
  assert.equal(await migrateOne("already-private"), "already");
  assert.equal(await migrateOne("invalid-public"), "skipped");
  assert.equal(await migrateOne("private-wins"), "moved");

  const migratedListing = (await getDoc(doc(adminDb, "rentStayListings", "legacy-public"))).data();
  const migratedPrivate = (await getDoc(doc(adminDb, "rentStayPrivate", "legacy-public"))).data();
  assert.equal(migratedListing.contactName, undefined);
  assert.equal(migratedListing.phone, undefined);
  assert.equal(migratedPrivate.contactName, "Test Owner");
  assert.equal(migratedPrivate.phone, "9876543210");

  const alreadyPrivateListingAfterMigration = (await getDoc(doc(adminDb, "rentStayListings", "already-private"))).data();
  assert.equal(alreadyPrivateListingAfterMigration.contactName, undefined);
  assert.equal(alreadyPrivateListingAfterMigration.phone, undefined);

  const skippedListing = (await getDoc(doc(adminDb, "rentStayListings", "invalid-public"))).data();
  assert.equal(skippedListing.contactName, "Test Owner");
  assert.equal(skippedListing.phone, "123");

  const conflictPrivate = (await getDoc(doc(adminDb, "rentStayPrivate", "private-wins"))).data();
  const conflictListing = (await getDoc(doc(adminDb, "rentStayListings", "private-wins"))).data();
  assert.equal(conflictPrivate.contactName, "Existing Private Owner");
  assert.equal(conflictPrivate.phone, "9876543212");
  assert.equal(conflictListing.contactName, undefined);
  assert.equal(conflictListing.phone, undefined);

  assert.equal((await getDoc(doc(adminDb, "rentStayCounters", "rent"))).data().lastNumber, 20);
  assert.equal((await getDoc(doc(adminDb, "rentStayCounters", "stay"))).data().lastNumber, 2);
});


test("Admin Rent/Stay activation transaction requires Approved state and a valid private contact", async () => {
  const adminDb = testEnv.authenticatedContext(ADMIN_UID).firestore();
  await seed("rentStayListings", "toggle-pending", rentStay({
    listingId: "RNT-TEST-31", category: "rent", approvalStatus: "pending", active: false
  }));
  const approvedWithoutContact = rentStay({
    listingId: "STY-TEST-32", approvalStatus: "approved", active: false
  });
  delete approvedWithoutContact.contactName;
  delete approvedWithoutContact.phone;
  await seed("rentStayListings", "toggle-approved-no-contact", approvedWithoutContact);
  await seed("rentStayListings", "toggle-approved-private", rentStay({
    listingId: "STY-TEST-33", approvalStatus: "approved", active: false
  }));
  await seed("rentStayPrivate", "toggle-approved-private", {
    listingId: "STY-TEST-33", contactName: "Private Test Owner", phone: "9876543213"
  });

  async function setActive(id, active) {
    return runTransaction(adminDb, async transaction => {
      const listingRef = doc(adminDb, "rentStayListings", id);
      const privateRef = doc(adminDb, "rentStayPrivate", id);
      const listingSnap = await transaction.get(listingRef);
      const privateSnap = await transaction.get(privateRef);
      if (!listingSnap.exists()) throw new Error("Listing not found.");
      const item = listingSnap.data();
      if (item.approvalStatus !== "approved") {
        throw new Error("Only an Approved listing can be activated or deactivated.");
      }
      if (active) {
        const existingPrivate = privateSnap.exists() ? privateSnap.data() : {};
        const existingName = String(existingPrivate.contactName || "").trim();
        const existingPhone = String(existingPrivate.phone || "").replace(/\\D/g, "");
        if (!existingName || existingPhone.length < 10 || existingPhone.length > 15) {
          const contactName = String(item.contactName || "").trim();
          const phone = String(item.phone || "").replace(/\\D/g, "");
          if (!contactName || phone.length < 10 || phone.length > 15) {
            throw new Error("Private contact details are missing.");
          }
          transaction.set(privateRef, {
            listingId: item.listingId || "", contactName, phone,
            createdAt: item.createdAt || serverTimestamp(), updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }
      transaction.update(listingRef, {
        ...(active ? { contactName: deleteField(), phone: deleteField() } : {}),
        active: !!active, updatedAt: serverTimestamp()
      });
    });
  }

  await assert.rejects(setActive("toggle-pending", true), /Only an Approved listing/);
  await assert.rejects(setActive("toggle-approved-no-contact", true), /Private contact details are missing/);
  await assertSucceeds(setActive("toggle-approved-private", true));
  const activeListing = (await getDoc(doc(adminDb, "rentStayListings", "toggle-approved-private"))).data();
  assert.equal(activeListing.active, true);
  assert.equal(activeListing.contactName, undefined);
  assert.equal(activeListing.phone, undefined);
  const privateContact = (await getDoc(doc(adminDb, "rentStayPrivate", "toggle-approved-private"))).data();
  assert.equal(privateContact.contactName, "Private Test Owner");
  assert.equal(privateContact.phone, "9876543213");
  await assertSucceeds(setActive("toggle-approved-private", false));
  assert.equal((await getDoc(doc(adminDb, "rentStayListings", "toggle-approved-private"))).data().active, false);
});
