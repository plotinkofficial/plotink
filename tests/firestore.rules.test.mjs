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
