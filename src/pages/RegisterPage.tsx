import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { useCoriapay } from '../context/CoriapayContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { calculatePasswordStrength, sanitizePhoneDigits } from '../utils/format';

export function RegisterPage() {
  const { navigate, countries, registerWithEmail, signInWithGoogle, pushToast } = useCoriapay();

  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('BJ');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);

  const selectedCountry = countries.find((c) => c.code === countryCode) || countries[0];
  const strength = calculatePasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      pushToast('error', 'Veuillez renseigner votre nom et votre prénom.');
      return;
    }
    if (password.length < 8) {
      pushToast('error', 'Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      pushToast('error', 'Les mots de passe ne correspondent pas.');
      return;
    }
    if (!acceptTerms) {
      pushToast('error', 'Veuillez accepter les conditions générales d’utilisation.');
      return;
    }

    setLoading(true);
    try {
      await registerWithEmail({
        firstName,
        lastName,
        email,
        phone: `${selectedCountry.dialCode} ${sanitizePhoneDigits(phone)}`,
        countryCode,
        password,
      });
    } catch {
      // toast handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      // toast handled in context
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F9F7] dark:bg-[#0B1611]">
      {/* Left Deep Emerald Panel */}
      <div className="lg:col-span-5 bg-gradient-to-br from-[#0D2E20] via-[#123D2B] to-[#16834B] text-white p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 space-y-8">
          <BrandLogo variant="sidebar" onClick={() => navigate('home')} className="w-fit" />

          <div className="space-y-4">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-tight">
              Votre argent,
              <br />
              vos projets,
              <br />
              <span className="text-[#F28C28]">votre Afrique.</span>
            </h1>
            <p className="text-sm text-[#CBE0D3] leading-relaxed max-w-sm">
              Rejoignez une plateforme fintech conçue pour des transferts simples, transparents et traçables entre pays africains.
            </p>
          </div>

          <div className="flex justify-center py-2">
            <div className="w-full max-w-[260px] aspect-[4/5] rounded-3xl overflow-hidden border-2 border-white/20 shadow-2xl shadow-black/25 bg-[#0D2E20]">
              <img
                src="/assets/characters/register_man.jpg"
                alt="Entrepreneur africain utilisant CORIAPAY sur son téléphone"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-4 pt-8 border-t border-white/15">
          {[
            { icon: <Send className="w-4 h-4" />, title: 'Transferts simplifiés', desc: 'Parcours guidé en 4 étapes claires.' },
            { icon: <ShieldCheck className="w-4 h-4" />, title: 'Protection des données', desc: 'Règles de sécurité strictes et isolation des profils.' },
            { icon: <Users className="w-4 h-4" />, title: 'Frais transparents', desc: 'Calculés côté serveur avant confirmation.' },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                {item.icon}
              </div>
              <div>
                <div className="text-sm font-bold">{item.title}</div>
                <div className="text-xs text-[#C1D8CA]">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Signup Form */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-lg">
          <div className="text-center mb-7">
            <h2 className="font-display font-extrabold text-3xl text-[#123D2B] dark:text-white">
              Rejoignez CORIAPAY
            </h2>
            <p className="text-sm text-[#607368] dark:text-[#9CB3A6] mt-1.5">
              Créez votre compte et simplifiez vos transferts d’argent à travers l’Afrique.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                  Nom
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#607368] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Ex : Diallo"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                  Prénom
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#607368] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ex : Aminata"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#607368] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemple@email.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Téléphone
              </label>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#16834B]/40 shrink-0"
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.dialCode}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhoneDigits(e.target.value))}
                  placeholder="97 12 34 56"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#607368] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 caractères"
                  className="w-full pl-9 pr-11 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#607368] cursor-pointer"
                  aria-label="Afficher le mot de passe"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-4 gap-1.5 h-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className="rounded-full transition-colors"
                        style={{
                          backgroundColor:
                            step <= strength.score ? strength.color : '#DCE5DF',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#607368] dark:text-[#9CB3A6]">Force du mot de passe :</span>
                    <span className="font-semibold" style={{ color: strength.color }}>
                      {strength.label}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                Confirmation du mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#607368] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le mot de passe"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#4B5B52] dark:text-[#A9BEB2] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#CED9D2] text-[#16834B] focus:ring-[#16834B]"
              />
              <span>
                J’accepte les <span className="font-semibold text-[#16834B] dark:text-[#52D187]">Conditions générales d’utilisation</span> et la <span className="font-semibold text-[#16834B] dark:text-[#52D187]">Politique de confidentialité</span>.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors shadow-md shadow-[#F28C28]/20 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Création en cours...' : 'Créer mon compte'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogle}
            className="mt-3 w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B] text-sm font-semibold text-[#202B25] dark:text-white hover:bg-[#F4F8F5] dark:hover:bg-[#162B22] transition-colors cursor-pointer"
          >
            Continuer avec Google
          </button>

          <p className="text-center text-xs text-[#4B5B52] dark:text-[#A9BEB2] mt-5">
            Vous avez déjà un compte ?{' '}
            <button
              type="button"
              onClick={() => navigate('login')}
              className="font-bold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
            >
              Connectez-vous
            </button>
          </p>

          <div className="mt-6 pt-4 border-t border-[#DCE5DF] dark:border-[#1E362B] flex items-center justify-center gap-2 text-xs text-[#607368] dark:text-[#9CB3A6]">
            <Lock className="w-3.5 h-3.5" />
            <span>Vos informations sont protégées et isolées.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
