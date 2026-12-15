const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

exports.createRentStayListing = onCall(
  { region: "asia-south1", enforceAppCheck: false },
  async (request) => {
    const data = request.data || {};
    const category = String(data.category || "").trim().toLowerCase();
    const title = String(data.title || "").trim();
    const location = String(data.location || "").trim();
    const price = String(data.price || "").trim();
    const contactName = String(data.contactName || "").trim();
    const phone = String(data.phone || "").replace(/\D/g, "");
    const details = String(data.details || "").trim();

    if (!["rent", "stay"].includes(category)) {
      throw new HttpsError("invalid-argument", "Please select Rent or Stay.");
    }
    if (!title || title.length > 100 || !location || location.length > 120 ||
        !price || price.length > 60 || !contactName || contactName.length > 80 ||
        phone.length < 10 || phone.length > 15 || details.length > 1200) {
      throw new HttpsError("invalid-argument", "Please provide valid listing details.");
    }

    const counterRef = db.collection("rentStayCounters").doc(category);
    const listingRef = db.collection("rentStayListings").doc();
    const initialNumber = category === "rent" ? 18 : 0;
    const prefix = category === "rent" ? "RNT" : "STY";

    const listingId = await db.runTransaction(async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const current = counterSnap.exists
        ? Number(counterSnap.data().lastNumber || 0)
        : initialNumber;
      const next = current + 1;
      const generatedId = `${prefix}-${String(next).padStart(4, "0")}`;

      tx.set(counterRef, {
        lastNumber: next,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });

      tx.create(listingRef, {
        listingId: generatedId,
        category,
        title,
        location,
        price,
        contactName,
        phone,
        details,
        approvalStatus: "pending",
        active: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        source: "public-form"
      });

      return generatedId;
    });

    return { success: true, listingId };
  }
);
