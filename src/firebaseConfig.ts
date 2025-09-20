// Import the functions you need from the SDKs you need
import { initializeApp, getApps } from "firebase/app";
import { getAnalytics, isSupported as analyticsIsSupported } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// Prefer environment variables (Vite: VITE_*) with fallback to existing values so app still runs.
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Only warn if apiKey missing (not because it starts with AIza — all valid keys do!)
if (!firebaseConfig.apiKey) {
    console.warn("Firebase API key missing. Set VITE_FIREBASE_API_KEY in .env file.");
}

// Initialize Firebase
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

// Analytics can throw in unsupported environments (SSR / test). Guard it.
let analytics: ReturnType<typeof getAnalytics> | undefined;
(async () => {
    try {
        if (typeof window !== 'undefined' && firebaseConfig.measurementId && await analyticsIsSupported()) {
            analytics = getAnalytics(app);
        }
    } catch (e) {
        console.warn("Firebase Analytics not initialized:", e);
    }
})();

const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);

export { db, auth, storage, analytics };
