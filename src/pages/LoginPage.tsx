import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Headphones,
  Lock,
  LogIn,
  Mail,
  Percent,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useCoriapay } from '../context/CoriapayContext';
import { BrandLogo } from '../components/common/BrandLogo';

export function LoginPage() {
  const {
    navigate,
    loginWithEmail,
    signInWithGoogle,
    language,
    setLanguage,
  } = useCoriapay();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      await loginWithEmail(email, password);
    } catch {
      // handled by context toast
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      // handled by context toast
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-[#F4FAF6] via-white to-[#EDF6F0] dark:from-[#0B1611] dark:via-[#0F1F18] dark:to-[#123D2B]/30">
      <div className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Branding Panel */}
        <div className="lg:col-span-7 space-y-6">
          <BrandLogo variant="wordmark" onClick={() => navigate('home')} />
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pt-2">
            <div className="md:col-span-7 space-y-5">
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight text-[#123D2B] dark:text-white">
                Bienvenue sur{' '}
                <span className="block">
                  <span>CORIA</span>
                  <span className="text-[#F28C28]">PAY</span>
                </span>
              </h1>
              <p className="text-base text-[#44564C] dark:text-[#BFD3C7] max-w-md">
                Transférez votre argent en toute confiance à travers l’Afrique.
              </p>
              <ul className="space-y-3 text-sm font-medium text-[#202B25] dark:text-[#E1ECE6]">
                <li className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#123D2B] text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  Sécurité et traçabilité complètes
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#F28C28] text-white flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </span>
                  Transferts rapides entre pays partenaires
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#16834B] text-white flex items-center justify-center shrink-0">
                    <Percent className="w-4 h-4" />
                  </span>
                  Frais transparents calculés côté serveur
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#123D2B] text-white flex items-center justify-center shrink-0">
                    <Headphones className="w-4 h-4" />
                  </span>
                  Assistance client réactive
                </li>
              </ul>
            </div>
            <div className="flex md:col-span-5 justify-center">
              <div className="w-full max-w-[270px] aspect-[3/4] rounded-3xl overflow-hidden shadow-xl shadow-[#123D2B]/15 border-4 border-white dark:border-[#1F3F30] bg-[#ECF6F0]">
                <img
                  src="/assets/characters/login_man.jpg"
                  alt="Client CORIAPAY satisfait utilisant l'application mobile"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-5 w-full max-w-md mx-auto">
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-3xl shadow-xl shadow-[#123D2B]/5 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <BrandLogo variant="icon" onClick={() => navigate('home')} />
              <div>
                <h2 className="font-display font-extrabold text-2xl text-[#123D2B] dark:text-white leading-none">
                  Connexion
                </h2>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1">
                  Accédez à votre compte CORIAPAY
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="sr-only" htmlFor="login-email">
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#123D2B] dark:text-[#8FB6A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Adresse e-mail"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
              </div>

              <div>
                <label className="sr-only" htmlFor="login-password">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#123D2B] dark:text-[#8FB6A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mot de passe"
                    className="w-full pl-10 pr-11 py-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#607368] hover:text-[#123D2B] dark:hover:text-white cursor-pointer"
                    aria-label="Afficher ou masquer le mot de passe"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[#4B5B52] dark:text-[#A9BEB2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="rounded border-[#CED9D2] text-[#16834B] focus:ring-[#16834B]"
                  />
                  Se souvenir de moi
                </label>
                <button
                  type="button"
                  onClick={() => navigate('forgot-password')}
                  className="font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors shadow-md shadow-[#F28C28]/20 disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {loading ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-[#607368] dark:text-[#9CB3A6]">
              <span className="flex-1 h-px bg-[#DCE5DF] dark:bg-[#1E362B]" />
              <span>Ou se connecter avec</span>
              <span className="flex-1 h-px bg-[#DCE5DF] dark:bg-[#1E362B]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#0E1C16] text-sm font-semibold text-[#202B25] dark:text-white hover:bg-[#F4F8F5] dark:hover:bg-[#162B22] transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continuer avec Google
            </button>

            <p className="text-center text-xs text-[#4B5B52] dark:text-[#A9BEB2] mt-5">
              Vous n’avez pas de compte ?{' '}
              <button
                type="button"
                onClick={() => navigate('register')}
                className="font-bold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
              >
                Créer un compte
              </button>
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Trust Footer */}
      <footer className="bg-[#123D2B] text-white/90 text-xs">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#F28C28]" />
            <span>CORIAPAY, une solution fiable pour vos transferts en Afrique.</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
              className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? 'Français' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('forgot-password')}
              className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Assistance</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
