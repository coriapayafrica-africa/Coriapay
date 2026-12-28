import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Calculator,
  Headphones,
  Handshake,
  LogIn,
  Send,
  ShieldCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useCoriapay } from '../context/CoriapayContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { OperatorMark } from '../components/common/OperatorMark';
import { requestServerQuote } from '../services/coriapayApi';
import { formatFcfa } from '../utils/format';
import type { PricingQuote } from '../types/coriapay';
import { OFFICIAL_SLOGAN } from '../config/catalogSeed';

export function HomePage() {
  const {
    navigate,
    countries,
    operators,
    pricingRules,
    firebaseUser,
    setTransferPrefill,
    pushToast,
    t,
  } = useCoriapay();

  const activeCountries = useMemo(
    () => countries.filter((c) => c.active),
    [countries]
  );

  const [sourceCountry, setSourceCountry] = useState('BJ');
  const [destCountry, setDestCountry] = useState('NE');
  const [amountInput, setAmountInput] = useState('50000');
  const [calculating, setCalculating] = useState(false);
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const launchCountries = activeCountries.length > 0 ? activeCountries : countries.slice(0, 2);

  const swapCountries = () => {
    setSourceCountry(destCountry);
    setDestCountry(sourceCountry);
    setQuote(null);
    setQuoteError(null);
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseInt(amountInput.replace(/\D/g, ''), 10);
    if (!numeric || numeric < 100) {
      setQuoteError('Veuillez saisir un montant valide en FCFA.');
      setQuote(null);
      return;
    }
    if (sourceCountry === destCountry) {
      setQuoteError('Choisissez deux pays différents.');
      setQuote(null);
      return;
    }

    const srcOp = operators.find((o) => o.countryCode === sourceCountry && o.active);
    const dstOp = operators.find((o) => o.countryCode === destCountry && o.active);

    setCalculating(true);
    setQuoteError(null);
    try {
      const result = await requestServerQuote({
        sourceCountry,
        destCountry,
        sourceOperatorId: srcOp?.id || '*',
        destOperatorId: dstOp?.id || '*',
        amount: numeric,
        pricingRules,
      });
      setQuote(result);
    } catch (err) {
      setQuote(null);
      setQuoteError(
        err instanceof Error
          ? err.message
          : "Aucune grille tarifaire active n'est encore configurée pour ce corridor."
      );
    } finally {
      setCalculating(false);
    }
  };

  const handleStartTransfer = () => {
    setTransferPrefill({
      sourceCountry,
      destCountry,
      amount: amountInput.replace(/\D/g, ''),
    });
    if (firebaseUser) {
      navigate('new-transfer');
    } else {
      pushToast('info', 'Connectez-vous ou créez un compte pour lancer votre demande.');
      navigate('register');
    }
  };

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F7F9F7] dark:bg-[#0B1611] text-[#202B25] dark:text-[#EDF4F0]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0F1F18]/95 backdrop-blur border-b border-[#DCE5DF] dark:border-[#1E362B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <BrandLogo variant="wordmark" onClick={() => navigate('home')} />

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#3C4C43] dark:text-[#CFE3D7]">
            <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="text-[#123D2B] dark:text-white font-semibold hover:text-[#16834B] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              {t('nav.home')}
            </button>
            <button type="button" onClick={() => scrollTo('comment-ca-marche')} className="hover:text-[#16834B] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              {t('nav.howItWorks')}
            </button>
            <button type="button" onClick={() => scrollTo('pays-disponibles')} className="hover:text-[#16834B] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              {t('nav.countries')}
            </button>
            <button type="button" onClick={() => scrollTo('avantages')} className="hover:text-[#16834B] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              {t('nav.advantages')}
            </button>
            <button type="button" onClick={() => navigate(firebaseUser ? 'support' : 'login')} className="hover:text-[#16834B] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              {t('nav.support')}
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#123D2B] text-white text-sm font-semibold hover:bg-[#16834B] transition-colors whitespace-nowrap cursor-pointer"
              >
                Mon espace
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#123D2B] dark:text-white hover:text-[#16834B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span className="hidden sm:inline">{t('nav.login')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('register')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#DC7B1E] transition-colors shadow-sm whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t('nav.register')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F4FAF6] via-white to-[#EDF7F1] dark:from-[#0C1A14] dark:via-[#0F2119] dark:to-[#123D2B]/40 border-b border-[#DCE5DF] dark:border-[#1E362B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-5 relative z-10">
              <h1 className="font-display font-extrabold text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] tracking-tight text-[#123D2B] dark:text-white text-balance">
                L’argent de l’Afrique,{' '}
                <span className="text-[#F28C28]">pour l’Afrique.</span>
              </h1>
              <p className="text-base sm:text-lg text-[#44564C] dark:text-[#BFD3C7] leading-relaxed max-w-lg">
                Envoyez et recevez de l’argent entre pays africains simplement via Mobile Money avec{' '}
                <strong className="text-[#123D2B] dark:text-white">CORIAPAY</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleStartTransfer}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#F28C28] text-white font-display font-bold text-sm sm:text-base hover:bg-[#DC7B1E] transition-colors shadow-md shadow-[#F28C28]/25 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Commencer un transfert
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                Corridors de lancement : Bénin (+229) et Niger (+227) · Tarification vérifiée côté serveur
              </p>
            </div>

            {/* Center Visual — Original CORIAPAY African Character */}
            <div className="flex lg:col-span-3 items-center justify-center relative">
              <div className="relative w-full max-w-[300px] sm:max-w-[320px] lg:max-w-none aspect-square rounded-3xl overflow-hidden shadow-xl shadow-[#123D2B]/15 border-4 border-white/80 dark:border-[#1F3F30] bg-[#ECF6F0]">
                <img
                  src="/assets/characters/hero_woman.jpg"
                  alt="Utilisatrice CORIAPAY effectuant un transfert mobile"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            {/* Right Transfer Estimator Card */}
            <div className="lg:col-span-4 relative z-10">
              <div className="bg-white dark:bg-[#12221B] rounded-2xl border border-[#DCE5DF] dark:border-[#1E362B] shadow-lg shadow-[#123D2B]/5 p-5 sm:p-6">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-xl bg-[#123D2B] text-white flex items-center justify-center shrink-0">
                    <ArrowLeftRight className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white leading-tight">
                      Préparez votre transfert
                    </h2>
                    <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                      Simulation basée sur les grilles actives
                    </p>
                  </div>
                </div>

                <form onSubmit={handleCalculate} className="space-y-4">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                        Départ
                      </label>
                      <select
                        value={sourceCountry}
                        onChange={(e) => {
                          setSourceCountry(e.target.value);
                          setQuote(null);
                          setQuoteError(null);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                      >
                        {launchCountries.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={swapCountries}
                      className="p-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F4F8F5] dark:bg-[#162B22] text-[#123D2B] dark:text-white hover:bg-[#ECF6F0] transition-colors cursor-pointer"
                      aria-label="Inverser les pays"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                        Destination
                      </label>
                      <select
                        value={destCountry}
                        onChange={(e) => {
                          setDestCountry(e.target.value);
                          setQuote(null);
                          setQuoteError(null);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                      >
                        {launchCountries.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                      Montant (FCFA)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value.replace(/\D/g, ''));
                        setQuote(null);
                        setQuoteError(null);
                      }}
                      placeholder="Ex : 50000"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                    />
                  </div>

                  {quote && (
                    <div className="rounded-xl bg-[#ECF6F0] dark:bg-[#163024] border border-[#BDE0CC] dark:border-[#26523E] p-3.5 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#4B5B52] dark:text-[#B4CBBF]">Montant</span>
                        <span className="font-semibold tabular-nums">{formatFcfa(quote.amount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4B5B52] dark:text-[#B4CBBF]">Frais vérifiés</span>
                        <span className="font-semibold tabular-nums">{formatFcfa(quote.fee)}</span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-[#BDE0CC] dark:border-[#26523E] text-sm font-bold text-[#123D2B] dark:text-white">
                        <span>Total à payer</span>
                        <span className="tabular-nums">{formatFcfa(quote.totalToPay)}</span>
                      </div>
                    </div>
                  )}

                  {quoteError && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200 leading-snug">
                      {quoteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={calculating}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#123D2B] text-white font-display font-bold text-sm hover:bg-[#16834B] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Calculator className="w-4 h-4" />
                    {calculating ? 'Calcul en cours...' : 'Calculer mon transfert'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Value Props Strip */}
      <section id="avantages" className="bg-white dark:bg-[#102019] border-b border-[#DCE5DF] dark:border-[#1E362B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { icon: <ShieldCheck className="w-6 h-6 text-[#123D2B] dark:text-[#52D187]" />, title: 'Sécurité avant tout', desc: 'Contrôle strict et traçabilité complète' },
            { icon: <Zap className="w-6 h-6 text-[#F28C28]" />, title: 'Transfert rapide', desc: 'Traitement dès confirmation du paiement' },
            { icon: <Handshake className="w-6 h-6 text-[#16834B] dark:text-[#52D187]" />, title: 'Frais transparents', desc: 'Calcul serveur en entiers FCFA' },
            { icon: <Headphones className="w-6 h-6 text-[#123D2B] dark:text-[#52D187]" />, title: 'Assistance dédiée', desc: 'Support et suivi des réclamations' },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#F2F7F4] dark:bg-[#162B22] flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div>
                <div className="font-display font-bold text-sm text-[#123D2B] dark:text-white">{item.title}</div>
                <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="comment-ca-marche" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-center justify-center gap-4 mb-10">
          <span className="hidden sm:block h-px w-20 bg-[#16834B]/40" />
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#123D2B] dark:text-white text-center">
            Comment ça marche ?
          </h2>
          <span className="hidden sm:block h-px w-20 bg-[#16834B]/40" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              num: '1',
              title: 'Créez votre demande',
              desc: 'Choisissez les pays, les opérateurs Mobile Money et le montant exact en FCFA.',
            },
            {
              num: '2',
              title: 'Effectuez votre paiement',
              desc: 'Suivez les instructions marchandes vérifiées puis transmettez votre référence.',
            },
            {
              num: '3',
              title: 'Suivez votre transfert',
              desc: 'Consultez chaque statut vérifié en temps réel et téléchargez votre reçu PDF.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="flex items-start gap-4 p-6 rounded-2xl bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B]"
            >
              <div className="w-11 h-11 rounded-full bg-[#DCEFE3] dark:bg-[#1D4030] text-[#123D2B] dark:text-[#6EE7A0] font-display font-extrabold text-lg flex items-center justify-center shrink-0">
                {step.num}
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-1">
                  {step.title}
                </h3>
                <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Countries & Operators Showcase */}
      <section id="pays-disponibles" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-[#123D2B] dark:text-white">
                Pays et opérateurs Mobile Money
              </h2>
              <p className="text-sm text-[#607368] dark:text-[#9CB3A6] mt-1">
                Architecture évolutive : Bénin et Niger au lancement, expansion panafricaine intégrée.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {launchCountries.map((country) => {
              const ops = operators.filter((o) => o.countryCode === country.code && o.active);
              return (
                <div
                  key={country.code}
                  className="p-5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B]"
                >
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{country.flag}</span>
                      <div>
                        <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                          {country.name}
                        </div>
                        <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                          Indicatif {country.dialCode} · {country.currency}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#16834B] dark:text-[#52D187]">
                      Disponible
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ops.map((op) => (
                      <div
                        key={op.id}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B]"
                      >
                        <OperatorMark operator={op} size="sm" />
                        <span className="text-xs font-medium text-[#202B25] dark:text-[#E1ECE6]">
                          {op.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Planned Expansion */}
          <div className="mt-5 pt-5 border-t border-[#DCE5DF] dark:border-[#1E362B] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#607368] dark:text-[#9CB3A6]">
            <span className="font-semibold text-[#123D2B] dark:text-white">Expansion prévue :</span>
            {countries
              .filter((c) => !c.active)
              .map((c) => (
                <span key={c.code} className="inline-flex items-center gap-1">
                  <span>{c.flag}</span>
                  <span>{c.name}</span>
                </span>
              ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        <div className="rounded-2xl bg-[#123D2B] px-6 sm:px-10 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-white">
              Rejoignez <span className="text-[#F28C28]">CORIAPAY</span> et simplifiez vos transferts à travers l’Afrique.
            </h2>
            <p className="text-sm text-[#BFD6C8] mt-1">
              Créez votre compte personnel en quelques instants et suivez vos opérations en toute transparence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(firebaseUser ? 'new-transfer' : 'register')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {firebaseUser ? 'Nouveau transfert' : 'Créer mon compte'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white dark:bg-[#0F1F18] border-t border-[#DCE5DF] dark:border-[#1E362B]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <BrandLogo variant="wordmark" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-[#4B5B52] dark:text-[#A9BEB2]">
            <span>© {new Date().getFullYear()} CORIAPAY</span>
            <span aria-hidden="true">·</span>
            <span>{OFFICIAL_SLOGAN}</span>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate(firebaseUser ? 'support' : 'login')} className="hover:text-[#16834B] cursor-pointer">
              Contact & Assistance
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
