import {
  sendEmailVerification,
  type ActionCodeSettings,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

export interface FirebaseEmailActionParams {
  mode: string | null;
  oobCode: string | null;
  continueUrl: string | null;
  lang: string | null;
  verifyReturn: boolean;
}

/**
 * Extracts Firebase email action parameters from either window.location.search
 * or a hash route query string (e.g. #/verify-email?mode=verifyEmail&oobCode=...).
 */
export function parseFirebaseEmailActionParams(): FirebaseEmailActionParams {
  const searchParams = new URLSearchParams(window.location.search);

  let hashParams = new URLSearchParams();
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex !== -1) {
    hashParams = new URLSearchParams(hash.slice(qIndex + 1));
  }

  const pick = (key: string): string | null =>
    searchParams.get(key) || hashParams.get(key) || null;

  return {
    mode: pick('mode'),
    oobCode: pick('oobCode'),
    continueUrl: pick('continueUrl'),
    lang: pick('lang'),
    verifyReturn: pick('verifyReturn') === '1',
  };
}

/**
 * Clears sensitive Firebase action parameters (oobCode, mode, verifyReturn)
 * from the visible browser URL without triggering a full page reload.
 */
export function cleanEmailActionUrl(): void {
  try {
    const url = new URL(window.location.href);
    ['mode', 'oobCode', 'apiKey', 'continueUrl', 'lang', 'verifyReturn'].forEach((k) =>
      url.searchParams.delete(k)
    );
    const baseHash = (url.hash || '').split('?')[0];
    const clean = `${url.pathname}${url.search}${baseHash}`;
    window.history.replaceState({}, document.title, clean || '/');
  } catch {
    // ignore history API restriction
  }
}

/**
 * Sends a Firebase email verification message using a fresh ID token and
 * a safe return URL back to CORIAPAY. Falls back gracefully if the current
 * preview origin isn't yet listed in Firebase authorized continue URIs.
 */
export async function sendFreshEmailVerification(user: FirebaseUser): Promise<void> {
  // Always ensure we don't send an expired ID token to Firebase sendOobCode endpoint
  try {
    await user.reload();
  } catch {
    // proceed to token refresh
  }
  await user.getIdToken(true);

  const actionCodeSettings: ActionCodeSettings = {
    url: `${window.location.origin}/?verifyReturn=1`,
    handleCodeInApp: false,
  };

  try {
    await sendEmailVerification(user, actionCodeSettings);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: string }).code)
        : '';
    // If preview domain isn't yet authorized as continueUrl in Firebase Console,
    // send with Firebase's default hosted action handler instead of failing completely.
    if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      await sendEmailVerification(user);
      return;
    }
    throw err;
  }
}

/**
 * Reloads the currently signed-in Firebase user, refreshes its ID token once
 * when verified, and synchronizes emailVerified=true in Firestore users/{uid}.
 */
export async function syncEmailVerificationWithProfile(
  user: FirebaseUser | null = auth.currentUser
): Promise<boolean> {
  if (!user) return false;
  await user.reload();
  const refreshed = auth.currentUser || user;
  if (!refreshed.emailVerified) return false;

  // Refresh the ID token so Firestore security rules & backend see email_verified=true
  await refreshed.getIdToken(true);

  try {
    await updateDoc(doc(db, 'users', refreshed.uid), {
      emailVerified: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not sync emailVerified to Firestore profile yet:', err);
  }
  return true;
}

/**
 * Always retrieves a valid Firebase ID token on demand and retries once
 * with forceRefresh=true if a backend endpoint reports an expired token.
 */
export async function fetchWithFreshIdToken(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const buildHeaders = async (forceRefresh: boolean) => {
    const headers = new Headers(init.headers);
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken(forceRefresh);
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  let res = await fetch(input, { ...init, headers: await buildHeaders(false) });
  if (res.status === 401 && auth.currentUser) {
    res = await fetch(input, { ...init, headers: await buildHeaders(true) });
  }
  return res;
}
