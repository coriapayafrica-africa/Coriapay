import React, { useCallback, useEffect, useRef, useState } from 'react';
import { applyActionCode, checkActionCode } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useCoriapay } from '../context/CoriapayContext';
import { auth } from '../firebase';
import {
  cleanEmailActionUrl,
  parseFirebaseEmailActionParams,
  syncEmailVerificationWithProfile,
} from '../utils/firebaseEmailVerification';

type VerifyStatus =
  | 'verifying'
  | 'success'
  | 'already_used'
  | 'expired'
  | 'invalid'
  | 'network_error';

function extractFirebaseCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: string }).code);
  }
  return '';
}

export function EmailVerificationPage() {
  const {
    authReady,
    firebaseUser,
    navigate,
    resendVerificationEmail,
    refreshProfile,
    pushToast,
  } = useCoriapay();

  // Capture action params immediately on mount so URL cleanup never loses them during retry
  const paramsRef = useRef(parseFirebaseEmailActionParams());
  const executedOnceRef = useRef(false);

  const [status, setStatus] = useState<VerifyStatus>('verifying');
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const runVerification = useCallback(async () => {
    setStatus('verifying');
    const { mode, oobCode, verifyReturn } = paramsRef.current;

    // CASE 1: Direct Firebase action link with oobCode (works WITHOUT active session / on any device)
    if (oobCode && (!mode || mode === 'verifyEmail')) {
      try {
        try {
          const info = await checkActionCode(auth, oobCode);
          if (info.data.email) {
            setTargetEmail(info.data.email);
          }
        } catch (checkErr) {
          const checkCode = extractFirebaseCode(checkErr);
          if (checkCode === 'auth/network-request-failed') {
            setStatus('network_error');
            return;
          }
          if (checkCode === 'auth/expired-action-code') {
            cleanEmailActionUrl();
            setStatus('expired');
            return;
          }
          // Ignore stale session token errors during pre-check; applyActionCode does not need an ID token.
          if (checkCode === 'auth/invalid-action-code') {
            try {
              const verified = await syncEmailVerificationWithProfile(auth.currentUser);
              if (verified) {
                await refreshProfile();
                cleanEmailActionUrl();
                setStatus('success');
                return;
              }
            } catch {
              // continue to already_used
            }
            cleanEmailActionUrl();
            setStatus('already_used');
            return;
          }
        }

        // Apply the action code directly — does NOT require an existing ID token or browser session!
        await applyActionCode(auth, oobCode);

        // If user is currently signed in in this browser, reload + refresh ID token + sync Firestore
        if (auth.currentUser) {
          try {
            await syncEmailVerificationWithProfile(auth.currentUser);
            await refreshProfile();
          } catch (syncErr) {
            console.warn('Session refresh after verification skipped:', syncErr);
          }
        }

        cleanEmailActionUrl();
        setStatus('success');
        return;
      } catch (err) {
        const code = extractFirebaseCode(err);
        if (code === 'auth/network-request-failed') {
          setStatus('network_error');
          return;
        }
        if (code === 'auth/expired-action-code') {
          cleanEmailActionUrl();
          setStatus('expired');
          return;
        }
        if (code === 'auth/invalid-action-code') {
          // Always check if the address is already verified before showing an error
          try {
            const verified = await syncEmailVerificationWithProfile(auth.currentUser);
            if (verified) {
              await refreshProfile();
              cleanEmailActionUrl();
              setStatus('success');
              return;
            }
          } catch {
            // ignore
          }
          cleanEmailActionUrl();
          setStatus('already_used');
          return;
        }
        cleanEmailActionUrl();
        setStatus('invalid');
        return;
      }
    }

    // CASE 2: Return from Firebase's hosted action page (?verifyReturn=1)
    if (verifyReturn) {
      if (!authReady) return;
      if (auth.currentUser) {
        try {
          const verified = await syncEmailVerificationWithProfile(auth.currentUser);
          setTargetEmail(auth.currentUser.email);
          if (verified) {
            await refreshProfile();
            cleanEmailActionUrl();
            setStatus('success');
            return;
          }
          cleanEmailActionUrl();
          setStatus('already_used');
          return;
        } catch (err) {
          const code = extractFirebaseCode(err);
          if (code === 'auth/network-request-failed') {
            setStatus('network_error');
            return;
          }
          setStatus('invalid');
          return;
        }
      }
      // User opened return link on a different browser/device where Firebase already verified on firebaseapp.com
      cleanEmailActionUrl();
      setStatus('success');
      return;
    }

    // CASE 3: User navigated manually to verify-email with no code
    if (!authReady) return;
    if (auth.currentUser) {
      try {
        const verified = await syncEmailVerificationWithProfile(auth.currentUser);
        setTargetEmail(auth.currentUser.email);
        if (verified) {
          await refreshProfile();
          setStatus('success');
          return;
        }
      } catch {
        setStatus('network_error');
        return;
      }
    }
    setStatus('invalid');
  }, [authReady, refreshProfile]);

  useEffect(() => {
    const needsAuthReady = !paramsRef.current.oobCode;
    if (needsAuthReady && !authReady) return;
    if (executedOnceRef.current) return;
    executedOnceRef.current = true;
    void runVerification();
  }, [authReady, runVerification]);

  const handleRetry = () => {
    executedOnceRef.current = true;
    void runVerification();
  };

  const handleResend = async () => {
    if (!firebaseUser) {
      navigate('login');
      return;
    }
    setResending(true);
    try {
      await resendVerificationEmail();
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : "Impossible d'envoyer un nouveau lien."
      );
    } finally {
      setResending(false);
    }
  };

  const handleGoToAccount = () => {
    navigate(firebaseUser ? 'dashboard' : 'login');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#F7F9F7] dark:bg-[#0B1611] text-[#202B25] dark:text-[#EDF4F0]">
      <div className="w-full max-w-md bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-3xl shadow-xl p-8 text-center space-y-6">
        <div className="flex justify-center">
          <BrandLogo variant="wordmark" onClick={() => navigate('home')} />
        </div>

        {status === 'verifying' && (
          <div className="space-y-4 py-4">
            <div className="w-16 h-16 rounded-2xl bg-[#ECF6F0] dark:bg-[#183528] text-[#16834B] flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#123D2B] dark:text-white">
              Vérification de votre adresse e-mail en cours...
            </h1>
            <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
              Merci de patienter un instant pendant que nous confirmons votre compte CORIAPAY.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#ECF6F0] dark:bg-[#183528] text-[#16834B] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#123D2B] dark:text-white">
              Adresse e-mail confirmée
            </h1>
            <p className="text-sm text-[#4B5B52] dark:text-[#C8DBD0] leading-relaxed">
              Félicitations ! Votre adresse e-mail a été vérifiée avec succès. Votre compte CORIAPAY est maintenant confirmé.
            </p>
            {targetEmail && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECF6F0] dark:bg-[#163125] text-xs font-mono font-semibold text-[#123D2B] dark:text-emerald-200">
                <MailCheck className="w-3.5 h-3.5 text-[#16834B]" />
                <span>{targetEmail}</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleGoToAccount}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#16834B] hover:bg-[#126b3d] text-white font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Accéder à mon compte</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {status === 'expired' && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-[#F28C28] flex items-center justify-center mx-auto">
              <AlertCircle className="w-9 h-9" />
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#123D2B] dark:text-white">
              Lien expiré
            </h1>
            <p className="text-sm text-[#4B5B52] dark:text-[#C8DBD0] leading-relaxed">
              Ce lien de vérification a expiré. Retournez sur CORIAPAY pour demander un nouveau lien.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={resending}
                onClick={() => void handleResend()}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#F28C28] hover:bg-[#dc7a1a] disabled:opacity-60 text-white font-display font-bold text-sm transition-colors cursor-pointer"
              >
                {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>Renvoyer un e-mail de vérification</span>
              </button>
              <button
                type="button"
                onClick={handleGoToAccount}
                className="w-full py-2.5 rounded-xl border border-[#DCE5DF] dark:border-[#244134] text-xs font-bold text-[#123D2B] dark:text-white cursor-pointer"
              >
                {firebaseUser ? 'Retour au tableau de bord' : 'Se connecter'}
              </button>
            </div>
          </div>
        )}

        {(status === 'already_used' || status === 'invalid') && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800/70 text-[#123D2B] dark:text-emerald-200 flex items-center justify-center mx-auto">
              <MailCheck className="w-9 h-9" />
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#123D2B] dark:text-white">
              {status === 'already_used' ? 'Lien déjà utilisé ou invalide' : 'Lien de vérification invalide'}
            </h1>
            <p className="text-sm text-[#4B5B52] dark:text-[#C8DBD0] leading-relaxed">
              Ce lien a déjà été utilisé ou n’est plus valide. Si votre adresse n’est pas encore confirmée, connectez-vous pour demander un nouveau lien de vérification.
            </p>
            <div className="space-y-2.5">
              {firebaseUser ? (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#F28C28] hover:bg-[#dc7a1a] disabled:opacity-60 text-white font-display font-bold text-sm transition-colors cursor-pointer"
                >
                  {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  <span>Renvoyer un e-mail de vérification</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#16834B] hover:bg-[#126b3d] text-white font-display font-bold text-sm transition-colors cursor-pointer"
                >
                  <span>Accéder à mon compte</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('home')}
                className="w-full py-2.5 rounded-xl border border-[#DCE5DF] dark:border-[#244134] text-xs font-bold text-[#123D2B] dark:text-white cursor-pointer"
              >
                Retour à l’accueil
              </button>
            </div>
          </div>
        )}

        {status === 'network_error' && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto">
              <WifiOff className="w-9 h-9" />
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#123D2B] dark:text-white">
              Connexion interrompue
            </h1>
            <p className="text-sm text-[#4B5B52] dark:text-[#C8DBD0] leading-relaxed">
              Une erreur réseau a empêché la vérification. Les informations de votre compte sont conservées ; veuillez réessayer.
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#16834B] hover:bg-[#126b3d] text-white font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Réessayer</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
