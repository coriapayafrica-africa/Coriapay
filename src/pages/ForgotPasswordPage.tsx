import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useCoriapay } from '../context/CoriapayContext';
import { BrandLogo } from '../components/common/BrandLogo';

export function ForgotPasswordPage() {
  const { navigate, requestPasswordReset } = useCoriapay();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch {
      // handled by toast
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0A261A] via-[#123D2B] to-[#16834B]">
      <div className="w-full max-w-md bg-white dark:bg-[#12221B] rounded-3xl shadow-2xl p-7 sm:p-9 text-center">
        <div className="flex justify-center mb-5">
          <BrandLogo variant="full" onClick={() => navigate('home')} />
        </div>

        <div className="w-16 h-16 rounded-full bg-[#ECF6F0] dark:bg-[#1C3B2C] border-2 border-[#F28C28]/60 flex items-center justify-center mx-auto mb-5">
          {sent ? (
            <CheckCircle2 className="w-7 h-7 text-[#16834B]" />
          ) : (
            <Lock className="w-7 h-7 text-[#123D2B] dark:text-[#52D187]" />
          )}
        </div>

        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#123D2B] dark:text-white">
          Mot de passe oublié <span className="text-[#F28C28]">?</span>
        </h1>
        <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mt-2 leading-relaxed">
          {sent
            ? 'Un lien sécurisé vient d’être envoyé à votre adresse e-mail si un compte lui est associé.'
            : 'Pas d’inquiétude. Indiquez l’adresse e-mail associée à votre compte et nous vous aiderons à retrouver votre accès.'}
        </p>

        {!sent ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-left">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1.5">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#123D2B] dark:text-[#8FB6A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemple@exemple.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors shadow-md shadow-[#F28C28]/20 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Envoi en cours...' : 'Envoyer le lien de réinitialisation'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => navigate('login')}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#123D2B] text-white font-display font-bold text-sm hover:bg-[#16834B] transition-colors cursor-pointer"
            >
              Retourner à la connexion
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => navigate('login')}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour à la connexion
        </button>

        <div className="mt-6 pt-5 border-t border-[#DCE5DF] dark:border-[#1E362B] space-y-2 text-xs text-[#607368] dark:text-[#9CB3A6]">
          <div className="flex items-center justify-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-[#16834B]" />
            <span>
              Besoin d’aide ? <span className="font-semibold text-[#F28C28]">support@coriapay.com</span>
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16834B]" />
            <span>Lien sécurisé et valable temporairement</span>
          </div>
        </div>
      </div>
    </div>
  );
}
