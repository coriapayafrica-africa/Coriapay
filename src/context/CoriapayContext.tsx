import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as firebaseUpdateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../firebase';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_COUNTRIES,
  DEFAULT_OPERATORS,
} from '../config/catalogSeed';
import { loadCatalogData, fetchUserNotifications, fetchUserTransactions } from '../services/coriapayApi';
import type {
  AppLanguage,
  AppRoute,
  AppSettings,
  AppTheme,
  Country,
  NotificationItem,
  Operator,
  PricingRule,
  TransferTransaction,
  UserProfile,
} from '../types/coriapay';
import { tr } from '../utils/i18n';
import {
  parseFirebaseEmailActionParams,
  sendFreshEmailVerification,
  syncEmailVerificationWithProfile,
} from '../utils/firebaseEmailVerification';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface TransferDraftPrefill {
  sourceCountry?: string;
  destCountry?: string;
  amount?: string;
}

interface CoriapayContextValue {
  // Navigation
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  selectedTransaction: TransferTransaction | null;
  setSelectedTransaction: (tx: TransferTransaction | null) => void;
  transferPrefill: TransferDraftPrefill;
  setTransferPrefill: (prefill: TransferDraftPrefill) => void;

  // Auth & User
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  ownerGateOpen: boolean;
  ownerSessionToken: string | null;
  ownerSessionEmail: string | null;
  openOwnerGate: () => void;
  closeOwnerGate: () => void;
  setOwnerSession: (token: string, email: string, idleTimeoutMs: number) => void;
  logoutOwner: () => Promise<void>;
  registerLogoTap: () => boolean;
  refreshProfile: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    countryCode: string;
    password: string;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;

  // Catalog & Data
  countries: Country[];
  operators: Operator[];
  pricingRules: PricingRule[];
  settings: AppSettings;
  transactions: TransferTransaction[];
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  reloadCatalog: () => Promise<void>;
  reloadUserData: () => Promise<void>;

  // Preferences
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  t: (key: string, fallback?: string) => string;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
}

const CoriapayContext = createContext<CoriapayContextValue | null>(null);

const PUBLIC_ROUTES: AppRoute[] = [
  'home',
  'login',
  'register',
  'forgot-password',
  'verify-email',
];

function resolveRouteFromHash(): AppRoute {
  // Prioritize Firebase email verification action links or return redirects
  // regardless of hash or existing browser session.
  const actionParams = parseFirebaseEmailActionParams();
  if (
    (actionParams.oobCode && (!actionParams.mode || actionParams.mode === 'verifyEmail')) ||
    actionParams.verifyReturn
  ) {
    return 'verify-email';
  }

  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
  const valid: AppRoute[] = [
    'home',
    'login',
    'register',
    'forgot-password',
    'verify-email',
    'dashboard',
    'new-transfer',
    'confirm-transfer',
    'payment',
    'transactions',
    'history',
    'notifications',
    'profile',
    'kyc',
    'support',
    'settings',
  ];
  return valid.includes(raw as AppRoute) ? (raw as AppRoute) : 'home';
}

export function CoriapayProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => resolveRouteFromHash());
  const [selectedTransaction, setSelectedTransaction] = useState<TransferTransaction | null>(null);
  const [transferPrefill, setTransferPrefill] = useState<TransferDraftPrefill>({
    sourceCountry: 'BJ',
    destCountry: 'NE',
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Private owner session held strictly in React memory (never localStorage/sessionStorage)
  const [ownerGateOpen, setOwnerGateOpen] = useState(false);
  const [ownerSessionToken, setOwnerSessionToken] = useState<string | null>(null);
  const [ownerSessionEmail, setOwnerSessionEmail] = useState<string | null>(null);
  const [ownerIdleTimeoutMs, setOwnerIdleTimeoutMs] = useState(15 * 60 * 1000);
  const logoTapTimestampsRef = useRef<number[]>([]);
  const ownerIdleTimerRef = useRef<number | null>(null);

  const [countries, setCountries] = useState<Country[]>(DEFAULT_COUNTRIES);
  const [operators, setOperators] = useState<Operator[]>(DEFAULT_OPERATORS);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [transactions, setTransactions] = useState<TransferTransaction[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('coriapay_lang');
    return saved === 'en' ? 'en' : 'fr';
  });

  const [theme, setThemeState] = useState<AppTheme>(() => {
    const saved = localStorage.getItem('coriapay_theme');
    return saved === 'dark' || saved === 'system' ? saved : 'light';
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setOwnerGateOpen(false);
    setRoute(next);
    window.location.hash = `#/${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openOwnerGate = useCallback(() => {
    setOwnerGateOpen(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const closeOwnerGate = useCallback(() => {
    setOwnerGateOpen(false);
  }, []);

  const registerLogoTap = useCallback((): boolean => {
    const now = Date.now();
    const windowMs = 4000;
    const recent = logoTapTimestampsRef.current.filter((ts) => now - ts <= windowMs);
    recent.push(now);
    if (recent.length >= 6) {
      logoTapTimestampsRef.current = [];
      openOwnerGate();
      return true;
    }
    logoTapTimestampsRef.current = recent;
    return false;
  }, [openOwnerGate]);

  const setOwnerSession = useCallback((token: string, email: string, idleTimeoutMs: number) => {
    setOwnerSessionToken(token);
    setOwnerSessionEmail(email);
    setOwnerIdleTimeoutMs(idleTimeoutMs || 15 * 60 * 1000);
    setOwnerGateOpen(true);
  }, []);

  const logoutOwner = useCallback(async () => {
    const token = ownerSessionToken;
    setOwnerSessionToken(null);
    setOwnerSessionEmail(null);
    setOwnerGateOpen(false);
    if (token) {
      try {
        await fetch('/api/owner/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error on client clear
      }
    }
  }, [ownerSessionToken]);

  // Automatic inactivity logout for active private owner session
  useEffect(() => {
    if (!ownerSessionToken) return;

    const resetTimer = () => {
      if (ownerIdleTimerRef.current !== null) {
        window.clearTimeout(ownerIdleTimerRef.current);
      }
      ownerIdleTimerRef.current = window.setTimeout(() => {
        void logoutOwner();
        pushToast('info', 'Session expirée après inactivité.');
      }, ownerIdleTimeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      if (ownerIdleTimerRef.current !== null) {
        window.clearTimeout(ownerIdleTimerRef.current);
        ownerIdleTimerRef.current = null;
      }
    };
  }, [logoutOwner, ownerIdleTimeoutMs, ownerSessionToken, pushToast]);

  // Sync hash changes (browser back/forward)
  useEffect(() => {
    const onHash = () => setRoute(resolveRouteFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Apply theme to <html>
  useEffect(() => {
    const apply = () => {
      const prefersDark =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldDark);
    };
    apply();
    localStorage.setItem('coriapay_theme', theme);
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    localStorage.setItem('coriapay_lang', lang);
  }, []);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    setThemeState(nextTheme);
    localStorage.setItem('coriapay_theme', nextTheme);
  }, []);

  const t = useCallback((key: string, fallback?: string) => tr(language, key, fallback), [language]);

  const reloadCatalog = useCallback(async () => {
    const data = await loadCatalogData();
    setCountries(data.countries);
    setOperators(data.operators);
    setPricingRules(data.pricingRules);
    setSettings(data.settings);
  }, []);

  const reloadUserData = useCallback(async () => {
    if (!firebaseUser) {
      setTransactions([]);
      setNotifications([]);
      return;
    }
    try {
      const [txs, notifs] = await Promise.all([
        fetchUserTransactions(firebaseUser.uid),
        fetchUserNotifications(firebaseUser.uid),
      ]);
      setTransactions(txs);
      setNotifications(notifs);
    } catch (err) {
      console.error('Failed to reload user data:', err);
    }
  }, [firebaseUser]);

  const ensureUserProfile = useCallback(
    async (fbUser: FirebaseUser): Promise<UserProfile> => {
      const ref = doc(db, 'users', fbUser.uid);
      const snap = await getDoc(ref);
      const matchesVerifiedOwner =
        Boolean(ownerSessionEmail) &&
        fbUser.email?.toLowerCase() === ownerSessionEmail?.toLowerCase() &&
        fbUser.emailVerified;

      let adminFlag = matchesVerifiedOwner;
      if (!adminFlag) {
        try {
          const admSnap = await getDoc(doc(db, 'admins', fbUser.uid));
          adminFlag = admSnap.exists();
        } catch {
          adminFlag = false;
        }
      }
      setIsAdmin(adminFlag);

      if (snap.exists()) {
        const existingData = snap.data() as UserProfile;
        if (fbUser.emailVerified && !existingData.emailVerified) {
          existingData.emailVerified = true;
          try {
            await updateDoc(ref, {
              emailVerified: true,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // keep local state synchronized even if offline
          }
        }
        setProfile(existingData);
        if (existingData.language) setLanguageState(existingData.language);
        if (existingData.theme) setThemeState(existingData.theme);
        return existingData;
      }

      const displayParts = (fbUser.displayName || '').trim().split(/\s+/);
      const firstName = displayParts[0] || '';
      const lastName = displayParts.slice(1).join(' ') || '';

      const created: UserProfile = {
        uid: fbUser.uid,
        firstName,
        lastName,
        email: fbUser.email || '',
        phone: fbUser.phoneNumber || '',
        countryCode: 'BJ',
        city: '',
        birthDate: '',
        role: 'USER',
        kycStatus: 'NON_VERIFIE',
        emailVerified: Boolean(fbUser.emailVerified),
        phoneVerified: Boolean(fbUser.phoneNumber),
        language: 'fr',
        theme: 'light',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, created);
        setProfile(created);
        return created;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
      }
    },
    [ownerSessionEmail]
  );

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser || firebaseUser;
    if (!current) return;
    try {
      await current.reload();
    } catch {
      // continue with cached user if network unreachable
    }
    const fresh = auth.currentUser || current;
    setFirebaseUser(fresh);
    await ensureUserProfile(fresh);
  }, [ensureUserProfile, firebaseUser]);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser || firebaseUser;
    if (!current) {
      pushToast('info', 'Veuillez vous connecter pour recevoir un nouveau lien de vérification.');
      navigate('login');
      return;
    }
    await current.reload();
    if (current.emailVerified) {
      await syncEmailVerificationWithProfile(current);
      await ensureUserProfile(current);
      pushToast('success', 'Votre adresse e-mail est déjà vérifiée.');
      return;
    }
    await sendFreshEmailVerification(current);
    pushToast('success', 'Un nouveau lien de vérification a été envoyé à votre boîte de réception.');
  }, [ensureUserProfile, firebaseUser, navigate, pushToast]);

  // Boot Firebase connectivity + catalog + auth listener
  useEffect(() => {
    void testConnection();
    void reloadCatalog();

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserProfile(user);
          const [txs, notifs] = await Promise.all([
            fetchUserTransactions(user.uid),
            fetchUserNotifications(user.uid),
          ]);
          setTransactions(txs);
          setNotifications(notifs);
        } catch (err) {
          console.error('Auth hydration error:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setTransactions([]);
        setNotifications([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [ensureUserProfile, reloadCatalog]);

  // Keep emailVerified automatically fresh when the user returns to the app after clicking their inbox link
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const current = auth.currentUser;
      if (!current || current.emailVerified) return;
      void syncEmailVerificationWithProfile(current).then((verified) => {
        if (verified && auth.currentUser) {
          setFirebaseUser(auth.currentUser);
          void ensureUserProfile(auth.currentUser);
        }
      });
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => document.removeEventListener('visibilitychange', onFocusOrVisible);
  }, [ensureUserProfile]);

  // Immediately re-evaluate admin role once the private owner session opens
  useEffect(() => {
    if (ownerSessionEmail && firebaseUser) {
      void ensureUserProfile(firebaseUser);
    }
  }, [ensureUserProfile, firebaseUser, ownerSessionEmail]);

  // Route guard for private routes
  useEffect(() => {
    if (!authReady) return;
    if (!ownerGateOpen && !firebaseUser && !PUBLIC_ROUTES.includes(route)) {
      navigate('login');
    }
  }, [authReady, firebaseUser, navigate, ownerGateOpen, route]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user);
      await reloadCatalog();
      pushToast('success', 'Connexion réussie à votre espace CORIAPAY.');
      navigate('dashboard');
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user') {
        pushToast('error', mapAuthError(error));
      }
      throw error;
    }
  }, [ensureUserProfile, navigate, pushToast, reloadCatalog]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await ensureUserProfile(cred.user);
        pushToast('success', 'Connexion réussie.');
        navigate('dashboard');
      } catch (error: unknown) {
        pushToast('error', mapAuthError(error));
        throw error;
      }
    },
    [ensureUserProfile, navigate, pushToast]
  );

  const registerWithEmail = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      countryCode: string;
      password: string;
    }) => {
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          params.email.trim(),
          params.password
        );
        const fullName = `${params.firstName.trim()} ${params.lastName.trim()}`.trim();
        await firebaseUpdateProfile(cred.user, { displayName: fullName });
        let verificationSent = true;
        try {
          await sendFreshEmailVerification(cred.user);
        } catch (verifyErr) {
          verificationSent = false;
          console.error('Verification email dispatch failed on signup:', verifyErr);
        }
        const profileDoc: UserProfile = {
          uid: cred.user.uid,
          firstName: params.firstName.trim(),
          lastName: params.lastName.trim(),
          email: params.email.trim(),
          phone: params.phone.trim(),
          countryCode: params.countryCode,
          city: '',
          birthDate: '',
          role: 'USER',
          kycStatus: 'NON_VERIFIE',
          emailVerified: false,
          phoneVerified: false,
          language,
          theme,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'users', cred.user.uid), profileDoc);
        setProfile(profileDoc);
        if (verificationSent) {
          pushToast('success', 'Compte créé ! Vérifiez votre boîte e-mail pour confirmer votre adresse.');
        } else {
          pushToast(
            'info',
            "Compte créé, mais l’e-mail de vérification n’a pas pu partir immédiatement. Cliquez sur « Renvoyer » depuis votre profil."
          );
        }
        navigate('dashboard');
      } catch (error: unknown) {
        pushToast('error', mapAuthError(error));
        throw error;
      }
    },
    [language, navigate, pushToast, theme]
  );

  const requestPasswordReset = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetEmail(auth, email.trim());
        pushToast('success', 'Un lien de réinitialisation a été envoyé à votre adresse e-mail.');
      } catch (error: unknown) {
        pushToast('error', mapAuthError(error));
        throw error;
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    await logoutOwner();
    await signOut(auth);
    setSelectedTransaction(null);
    pushToast('info', 'Vous avez été déconnecté.');
    navigate('home');
  }, [logoutOwner, navigate, pushToast]);

  const updateUserProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!firebaseUser) return;
      const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const keys: Array<keyof UserProfile> = [
        'firstName',
        'lastName',
        'phone',
        'countryCode',
        'city',
        'birthDate',
        'language',
        'theme',
      ];
      for (const k of keys) {
        if (patch[k] !== undefined) allowed[k] = patch[k];
      }
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), allowed);
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
        if (patch.language) setLanguage(patch.language);
        if (patch.theme) setTheme(patch.theme);
        pushToast('success', 'Profil et préférences enregistrés.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser, pushToast, setLanguage, setTheme]
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value: CoriapayContextValue = {
    route,
    navigate,
    selectedTransaction,
    setSelectedTransaction,
    transferPrefill,
    setTransferPrefill,
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    ownerGateOpen,
    ownerSessionToken,
    ownerSessionEmail,
    openOwnerGate,
    closeOwnerGate,
    setOwnerSession,
    logoutOwner,
    registerLogoTap,
    refreshProfile,
    resendVerificationEmail,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    logout,
    updateUserProfile,
    countries,
    operators,
    pricingRules,
    settings,
    transactions,
    notifications,
    unreadNotificationsCount,
    reloadCatalog,
    reloadUserData,
    language,
    setLanguage,
    theme,
    setTheme,
    t,
    toasts,
    pushToast,
    dismissToast,
  };

  return <CoriapayContext.Provider value={value}>{children}</CoriapayContext.Provider>;
}

export function useCoriapay(): CoriapayContextValue {
  const ctx = useContext(CoriapayContext);
  if (!ctx) throw new Error('useCoriapay must be used inside CoriapayProvider');
  return ctx;
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Cette adresse e-mail est déjà associée à un compte.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/operation-not-allowed':
      return "Le fournisseur E-mail/Mot de passe doit être activé dans la console Firebase. Utilisez Google en attendant.";
    case 'auth/invalid-email':
      return "Le format de l'adresse e-mail est invalide.";
    case 'auth/unauthorized-domain':
      return `Domaine non autorisé (${window.location.hostname}). Ajoutez-le dans Firebase Console → Authentication → Paramètres → Domaines autorisés.`;
    case 'auth/popup-blocked':
      return 'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les fenêtres pop-up ou utilisez E-mail/Mot de passe.';
    case 'auth/expired-action-code':
      return 'Ce lien de vérification a expiré. Demandez un nouveau lien.';
    case 'auth/invalid-action-code':
      return 'Ce lien a déjà été utilisé ou n’est plus valide.';
    case 'auth/user-token-expired':
      return 'Votre session a expiré. Veuillez vous reconnecter.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Veuillez réessayer dans quelques instants.';
    default:
      return error instanceof Error ? error.message : 'Erreur d’authentification.';
  }
}
