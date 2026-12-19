import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDEXN8qvN0rEOnwO__X3uk5krNnDltGQ6g",
  authDomain: "plotink-d7fcb.firebaseapp.com",
  projectId: "plotink-d7fcb",
  storageBucket: "plotink-d7fcb.firebasestorage.app",
  messagingSenderId: "383004515902",
  appId: "1:383004515902:web:9a2723761b0a48530bfb6f",
  measurementId: "G-ML6HP5NX8Q"
};

export const ADMIN_UID = "1pmppqB4cpOrEsdb3txdZlPXawZ2";
export const app = initializeApp(firebaseConfig, "mdevbhoomi");
export const auth = getAuth(app);
export const db = getFirestore(app);
