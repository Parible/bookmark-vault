import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, GoogleAuthProvider, GithubAuthProvider, signInWithPopup, linkWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { initializeFirestore, memoryLocalCache, connectFirestoreEmulator } from 'firebase/firestore';
const env = import.meta.env;
const emulator = env.DEV && env.VITE_USE_EMULATORS === 'true';
const config = emulator ? { apiKey: 'demo-key', authDomain: 'demo-bookmark-vault.firebaseapp.com', projectId: 'demo-bookmark-vault', appId: 'demo-app' } : {
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID
};
export const configured = !!(config.apiKey && config.authDomain && config.projectId && config.appId);
const app = configured ? initializeApp(config) : null;
export const auth = app && getAuth(app);
// Memory cache prevents saved bookmark contents from lingering on disk after sign-out.
export const db = app && initializeFirestore(app, { localCache: memoryLocalCache() });
if (emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }
const provider = kind => kind === 'google' ? new GoogleAuthProvider() : new GithubAuthProvider();
export const login = kind => signInWithPopup(auth, provider(kind));
export const linkProvider = kind => linkWithPopup(auth.currentUser, provider(kind));
export const logout = () => signOut(auth);
export const observeAuth = callback => onAuthStateChanged(auth, callback);
export function errorText(error) {
  if (error?.code === 'auth/account-exists-with-different-credential') return 'This email already has an account. Sign in with the original provider, then connect the other provider from your account.';
  if (error?.code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups and try again.';
  if (error?.code === 'auth/popup-closed-by-user') return 'Sign-in was cancelled.';
  if (error?.code === 'permission-denied') return 'Permission denied. Confirm that Firestore rules are deployed and you are signed in.';
  if (error?.code === 'resource-exhausted') return 'The database free quota may be exhausted. Please try again later.';
  if (error?.code === 'unavailable') return 'The service is temporarily unavailable. Check your connection.';
  return error?.message || 'Something went wrong. Please try again.';
}
