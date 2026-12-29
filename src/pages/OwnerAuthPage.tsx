import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { OFFICIAL_ICON_URL } from '../config/catalogSeed';
import { useCoriapay } from '../context/CoriapayContext';

type GateStep = 'loading' | 'claim' | 'credentials' | 'otp';

async function readOwnerJson<T>(res: Response): Promise<Partial<T> & { error?: string; message?: string }> {
  type OwnerResp = Partial<T> & { error?: string; message?: string };
  const raw = await res.text();
  if (!raw) {
    return (res.status === 404
      ? {
          error: 'HTTP_404',
          message:
            "Service d'authentification introuvable sur cette URL (HTTP 404). Vérifiez que le serveur backend (server.ts) est bien démarré et publié sur cette adresse.",
        }
      : {}) as OwnerResp;
  }
  try {
    return JSON.parse(raw) as OwnerResp;
  } catch {
    if (res.status === 404) {
      return {
        error: 'HTTP_404',
        message:
          "Service d'authentification introuvable sur cette URL (HTTP 404). Le serveur backend Node/Express (server.ts) n'est pas actif sur cet hébergement.",
      } as OwnerResp;
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      return {
        error: `HTTP_${res.status}`,
        message: `Le serveur de vérification n’a pas répondu correctement (HTTP ${res.status}). Réessayez.`,
      } as OwnerResp;
    }
    return {
      error: `HTTP_${res.status}`,
      message: `Réponse inattendue du serveur de vérification (HTTP ${res.status}).`,
    } as OwnerResp;
  }
}

export function OwnerAuthPage() {
  const { closeOwnerGate, setOwnerSession, pushToast } = useCoriapay();

  const [step, setStep] = useState<GateStep>('loading');
  const [emailTransportConfigured, setEmailTransportConfigured] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [challengeId, setChallengeId] = useState('');
  const [emailMasked, setEmailMasked] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [expiresInSec, setExpiresInSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadStatus = async () => {
    setStep('loading');
    setError(null);
    try {
      const res = await fetch('/api/owner/status');
      const data = await readOwnerJson<{
        needsFirstRunSetup: boolean;
        emailTransportConfigured: boolean;
      }>(res);
      if (!res.ok) {
        setError(data.message || `Service de vérification indisponible (HTTP ${res.status}).`);
        setStep('credentials');
        return;
      }
      setEmailTransportConfigured(Boolean(data.emailTransportConfigured));
      setStep(data.needsFirstRunSetup ? 'claim' : 'credentials');
    } catch {
      setError('Impossible de joindre le service de vérification.');
      setStep('credentials');
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = window.setInterval(() => {
      setExpiresInSec((s) => (s > 0 ? s - 1 : 0));
      setResendCooldownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, newPassword, confirmPassword }),
      });
      const data = await readOwnerJson<{ ok?: boolean; message?: string }>(res);
      if (!res.ok) {
        setError(data.message || 'Impossible de finaliser la configuration.');
        return;
      }
      setInfo(data.message || 'Mot de passe configuré. Vous pouvez maintenant vous connecter.');
      setNewPassword('');
      setConfirmPassword('');
      setStep('credentials');
    } catch {
      setError('Erreur réseau lors de la configuration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await readOwnerJson<{
        error?: string;
        message?: string;
        challengeId?: string;
        emailMasked?: string;
        expiresInSec?: number;
        resendCooldownSec?: number;
      }>(res);
      if (!res.ok) {
        if (data.error === 'SETUP_REQUIRED') {
          setStep('claim');
        }
        if (data.error === 'INVALID_CREDENTIALS') {
          setError(
            "Identifiants invalides. Vérifiez l’adresse e-mail autorisée et le mot de passe propriétaire (OWNER_PASSWORD défini dans Settings → Secrets, distinct du mot de passe Firebase)."
          );
          return;
        }
        setError(data.message || 'Identifiants invalides.');
        return;
      }
      setChallengeId(data.challengeId || '');
      setEmailMasked(data.emailMasked || '');
      setExpiresInSec(data.expiresInSec || 300);
      setResendCooldownSec(data.resendCooldownSec || 60);
      setPassword('');
      setOtpCode('');
      setInfo(`Un code à usage unique a été envoyé à ${data.emailMasked || 'votre boîte e-mail'}.`);
      setStep('otp');
    } catch {
      setError('Erreur réseau lors de la vérification.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('Veuillez saisir les 6 chiffres reçus par e-mail.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: cleaned }),
      });
      const data = await readOwnerJson<{
        token?: string;
        email?: string;
        idleTimeoutMs?: number;
        message?: string;
      }>(res);
      if (!res.ok || !data.token || !data.email) {
        setError(data.message || 'Code de vérification invalide.');
        return;
      }
      setOwnerSession(data.token, data.email, data.idleTimeoutMs || 15 * 60 * 1000);
      pushToast('success', 'Session sécurisée ouverte.');
    } catch {
      setError('Erreur réseau lors de la validation du code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldownSec > 0 || !challengeId) return;
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId }),
      });
      const data = await readOwnerJson<{
        expiresInSec?: number;
        resendCooldownSec?: number;
        message?: string;
      }>(res);
      if (!res.ok) {
        setError(data.message || 'Impossible de renvoyer le code.');
        return;
      }
      setExpiresInSec(data.expiresInSec || 300);
      setResendCooldownSec(data.resendCooldownSec || 60);
      setOtpCode('');
      setInfo('Un nouveau code vient d’être envoyé par e-mail.');
    } catch {
      setError('Erreur réseau lors du renvoi.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#071A12] via-[#0D2E20] to-[#123D2B]">
      <div className="w-full max-w-md bg-white dark:bg-[#102019] border border-[#234737]/20 dark:border-[#244A3A] rounded-3xl shadow-2xl p-7 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={closeOwnerGate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] hover:text-[#123D2B] dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Fermer
          </button>
          <img
            src={OFFICIAL_ICON_URL}
            alt="CORIAPAY"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl bg-white object-contain shadow-sm"
          />
        </div>

        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#ECF6F0] dark:bg-[#183528] text-[#123D2B] dark:text-[#52D187] flex items-center justify-center mx-auto mb-3">
            {step === 'otp' ? <KeyRound className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#123D2B] dark:text-white">
            {step === 'claim'
              ? 'Configuration initiale'
              : step === 'otp'
              ? 'Code de vérification'
              : 'Accès sécurisé'}
          </h1>
          <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1.5 leading-relaxed">
            {step === 'claim'
              ? 'Définissez votre mot de passe personnel fort (minimum 12 caractères, majuscule, minuscule, chiffre et symbole).'
              : step === 'otp'
              ? `Saisissez le code à 6 chiffres envoyé à ${emailMasked || 'votre adresse e-mail'}.`
              : 'Vérification renforcée en plusieurs étapes.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 flex items-start gap-2.5 text-xs text-red-800 dark:text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="mb-4 rounded-xl bg-[#ECF6F0] dark:bg-[#163024] border border-[#BDE0CC] dark:border-[#26523E] p-3 flex items-start gap-2.5 text-xs text-[#123D2B] dark:text-[#CBE6D6]">
            <CheckCircle2 className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        {step === 'loading' && (
          <div className="py-10 text-center text-xs text-[#607368] dark:text-[#9CB3A6]">
            Vérification en cours...
          </div>
        )}

        {step === 'claim' && (
          <form onSubmit={handleClaim} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Adresse e-mail autorisée
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Nouveau mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#607368] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Confirmation du mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#123D2B] text-white font-display font-bold text-sm hover:bg-[#16834B] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enregistrement...' : 'Enregistrer le mot de passe'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 'credentials' && (
          <form onSubmit={handleLogin} className="space-y-4">
            {!emailTransportConfigured && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                L’envoi d’e-mail de vérification n’est pas encore configuré sur ce serveur. Définissez{' '}
                <code className="font-mono font-semibold">SMTP_HOST</code>,{' '}
                <code className="font-mono font-semibold">SMTP_PORT</code>,{' '}
                <code className="font-mono font-semibold">SMTP_USER</code>,{' '}
                <code className="font-mono font-semibold">SMTP_PASS</code> et{' '}
                <code className="font-mono font-semibold">SMTP_FROM</code> dans les secrets du serveur pour recevoir le code à usage unique.
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#607368] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Vérification...' : 'Continuer'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1.5 text-center">
                Code à 6 chiffres
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full text-center tracking-[0.6em] font-mono font-extrabold text-2xl py-3.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0B1712] focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
              />
              <div className="flex items-center justify-between text-[11px] text-[#607368] dark:text-[#9CB3A6] mt-2">
                <span>
                  Expiration :{' '}
                  <strong className="font-mono tabular-nums text-[#123D2B] dark:text-white">
                    {formatCountdown(expiresInSec)}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={resendCooldownSec > 0 || submitting}
                  onClick={() => void handleResendOtp()}
                  className="inline-flex items-center gap-1 font-semibold text-[#16834B] dark:text-[#52D187] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  {resendCooldownSec > 0 ? `Renvoyer (${resendCooldownSec}s)` : 'Renvoyer un code'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || expiresInSec === 0}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#123D2B] text-white font-display font-bold text-sm hover:bg-[#16834B] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Validation...' : 'Valider le code'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('credentials');
                setError(null);
                setInfo(null);
              }}
              className="w-full text-center text-xs font-semibold text-[#607368] hover:underline cursor-pointer"
            >
              Revenir à la saisie des identifiants
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
