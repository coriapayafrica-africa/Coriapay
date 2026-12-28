import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Calculator,
  Check,
  FileUp,
  Headphones,
  ShieldCheck,
  Upload,
  User,
  UserPlus,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { OperatorMark } from '../components/common/OperatorMark';
import { TransferStepper } from '../components/common/TransferStepper';
import { useCoriapay } from '../context/CoriapayContext';
import {
  createTransferRequest,
  requestServerQuote,
  requestTransactionReference,
} from '../services/coriapayApi';
import { formatFcfa, makeSafeId, safeFileName, sanitizePhoneDigits } from '../utils/format';
import type { PricingQuote } from '../types/coriapay';

const QUICK_AMOUNTS = [5000, 10000, 25000, 50000, 100000];

export function NewTransferPage() {
  const {
    navigate,
    profile,
    countries,
    operators,
    pricingRules,
    settings,
    transferPrefill,
    setSelectedTransaction,
    reloadUserData,
    pushToast,
  } = useCoriapay();

  const activeCountries = useMemo(
    () => countries.filter((c) => c.active),
    [countries]
  );

  const [sourceCountry, setSourceCountry] = useState(transferPrefill.sourceCountry || 'BJ');
  const [destCountry, setDestCountry] = useState(transferPrefill.destCountry || 'NE');
  const [amountStr, setAmountStr] = useState(transferPrefill.amount || '');

  const srcOperators = useMemo(
    () => operators.filter((o) => o.countryCode === sourceCountry && o.active && o.canSend),
    [operators, sourceCountry]
  );
  const dstOperators = useMemo(
    () => operators.filter((o) => o.countryCode === destCountry && o.active && o.canReceive),
    [operators, destCountry]
  );

  const [sourceOperatorId, setSourceOperatorId] = useState('');
  const [destOperatorId, setDestOperatorId] = useState('');

  useEffect(() => {
    if (!srcOperators.some((o) => o.id === sourceOperatorId)) {
      setSourceOperatorId(srcOperators[0]?.id || '');
    }
  }, [srcOperators, sourceOperatorId]);

  useEffect(() => {
    if (!dstOperators.some((o) => o.id === destOperatorId)) {
      setDestOperatorId(dstOperators[0]?.id || '');
    }
  }, [dstOperators, destOperatorId]);

  const [senderName, setSenderName] = useState(
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ')
  );
  const [senderPhone, setSenderPhone] = useState(
    sanitizePhoneDigits(profile?.phone || '')
  );
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const idempotencyKeyRef = useRef<string>(makeSafeId('idem'));

  const srcCountryObj = countries.find((c) => c.code === sourceCountry);
  const dstCountryObj = countries.find((c) => c.code === destCountry);
  const srcOpObj = operators.find((o) => o.id === sourceOperatorId);
  const dstOpObj = operators.find((o) => o.id === destOperatorId);

  const amountInt = parseInt(amountStr.replace(/\D/g, ''), 10) || 0;
  const requireScreenshot = settings.requireTransferScreenshot;

  // Debounced server-side pricing quote
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    if (!amountInt || !sourceOperatorId || !destOperatorId) return;
    if (sourceCountry === destCountry) {
      setQuoteError('Le pays de départ et de destination doivent être différents.');
      return;
    }
    if (srcCountryObj && amountInt < srcCountryObj.minAmount) {
      setQuoteError(`Montant minimum : ${formatFcfa(srcCountryObj.minAmount)}.`);
      return;
    }
    if (srcCountryObj && amountInt > srcCountryObj.maxAmount) {
      setQuoteError(`Montant maximum : ${formatFcfa(srcCountryObj.maxAmount)}.`);
      return;
    }

    const timer = window.setTimeout(async () => {
      setQuoteLoading(true);
      try {
        const result = await requestServerQuote({
          sourceCountry,
          destCountry,
          sourceOperatorId,
          destOperatorId,
          amount: amountInt,
          pricingRules,
        });
        setQuote(result);
        setQuoteError(null);
      } catch (err) {
        setQuote(null);
        setQuoteError(
          err instanceof Error
            ? err.message
            : "Aucune grille tarifaire valide n'est configurée pour cette opération."
        );
      } finally {
        setQuoteLoading(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [
    amountInt,
    destCountry,
    destOperatorId,
    pricingRules,
    sourceCountry,
    sourceOperatorId,
    srcCountryObj,
  ]);

  const swapCountries = () => {
    setSourceCountry(destCountry);
    setDestCountry(sourceCountry);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast('error', 'Le fichier ne doit pas dépasser 5 Mo.');
      return;
    }
    setAttachmentName(safeFileName(file.name));
  };

  const canSubmit =
    Boolean(quote) &&
    confirmed &&
    senderName.trim().length >= 2 &&
    senderPhone.length >= 7 &&
    recipientName.trim().length >= 2 &&
    recipientPhone.length >= 7 &&
    (!requireScreenshot || Boolean(attachmentName)) &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !quote || !srcOpObj || !dstOpObj) return;
    if (!canSubmit) {
      if (requireScreenshot && !attachmentName) {
        pushToast('error', 'Veuillez ajouter la capture d’écran obligatoire de la transaction.');
      }
      return;
    }

    setSubmitting(true);
    try {
      const { transactionId, reference } = await requestTransactionReference({
        sourceCountry,
        destCountry,
        sourceOperatorId,
        destOperatorId,
        amount: quote.amount,
        fee: quote.fee,
        totalToPay: quote.totalToPay,
        pricingRuleId: quote.pricingRuleId,
        quoteSignature: quote.quoteSignature,
      });

      const createdTx = await createTransferRequest({
        txId: transactionId,
        reference,
        idempotencyKey: idempotencyKeyRef.current,
        user: profile,
        sourceCountry,
        destCountry,
        sourceOperator: srcOpObj,
        destOperator: dstOpObj,
        senderName,
        senderPhone: `${srcCountryObj?.dialCode || ''} ${senderPhone}`.trim(),
        recipientName,
        recipientPhone: `${dstCountryObj?.dialCode || ''} ${recipientPhone}`.trim(),
        quote,
        attachmentName: attachmentName || undefined,
      });

      idempotencyKeyRef.current = makeSafeId('idem');
      setSelectedTransaction(createdTx);
      await reloadUserData();
      pushToast('success', `Demande enregistrée avec la référence ${reference}.`);
      navigate('confirm-transfer');
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors de la création de la demande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Nouvelle demande de transfert"
      subtitle="Remplissez les informations ci-dessous pour préparer votre transfert d’argent"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
            Une demande de transfert n’est jamais considérée comme un paiement exécuté.
          </p>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#ECF6F0] dark:bg-[#163024] border border-[#BDE0CC] dark:border-[#26523E] text-xs font-semibold text-[#123D2B] dark:text-[#6EE7A0]">
            <ShieldCheck className="w-4 h-4" />
            <span>Calcul vérifié côté serveur</span>
          </div>
        </div>

        <TransferStepper currentStep={1} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Columns */}
          <div className="lg:col-span-8 space-y-5">
            {/* Countries */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
              <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Où souhaitez-vous envoyer votre argent ?
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1.5">
                    Pays de départ
                  </label>
                  <select
                    value={sourceCountry}
                    onChange={(e) => setSourceCountry(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  >
                    {activeCountries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name} ({c.dialCode} · {c.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={swapCountries}
                  className="mx-auto p-3 rounded-full bg-[#ECF6F0] dark:bg-[#183326] text-[#16834B] dark:text-[#52D187] hover:bg-[#DCEFE3] transition-colors cursor-pointer"
                  aria-label="Inverser départ et destination"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1.5">
                    Pays de destination
                  </label>
                  <select
                    value={destCountry}
                    onChange={(e) => setDestCountry(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  >
                    {activeCountries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name} ({c.dialCode} · {c.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Mobile Money Operators */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6 space-y-5">
              <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Choisissez les opérateurs Mobile Money
              </h2>

              <div>
                <div className="text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-2.5">
                  Opérateur de départ ({srcCountryObj?.name})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {srcOperators.map((op) => {
                    const active = sourceOperatorId === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setSourceOperatorId(op.id)}
                        className={`relative p-3.5 rounded-xl border text-center flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#16834B] bg-[#ECF6F0] dark:bg-[#183326]'
                            : 'border-[#DCE5DF] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] hover:border-[#16834B]/50'
                        }`}
                      >
                        {active && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#16834B] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        <OperatorMark operator={op} />
                        <span className="text-xs font-semibold text-[#123D2B] dark:text-white leading-tight">
                          {op.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-2.5">
                  Opérateur de réception ({dstCountryObj?.name})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {dstOperators.map((op) => {
                    const active = destOperatorId === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setDestOperatorId(op.id)}
                        className={`relative p-3.5 rounded-xl border text-center flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#16834B] bg-[#ECF6F0] dark:bg-[#183326]'
                            : 'border-[#DCE5DF] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] hover:border-[#16834B]/50'
                        }`}
                      >
                        {active && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#16834B] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        <OperatorMark operator={op} />
                        <span className="text-xs font-semibold text-[#123D2B] dark:text-white leading-tight">
                          {op.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Amount */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
              <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-3">
                Quel montant souhaitez-vous transférer ?
              </h2>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
                  placeholder="0"
                  className="w-full px-4 py-3.5 pr-20 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-2xl font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#16834B] dark:text-[#52D187]">
                  FCFA
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Montants entiers FCFA (aucun arrondi flottant)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AMOUNTS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountStr(String(val))}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        amountInt === val
                          ? 'bg-[#123D2B] text-white'
                          : 'bg-[#EEF3EF] dark:bg-[#193326] text-[#123D2B] dark:text-[#CBE0D3] hover:bg-[#DCEFE3]'
                      }`}
                    >
                      {val.toLocaleString('fr-FR')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sender & Recipient */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-3.5">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-[#123D2B] dark:text-white">
                  <User className="w-4 h-4 text-[#16834B]" />
                  Informations de l’expéditeur
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Ex : Amadou Koudjo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                    Téléphone ({srcCountryObj?.name})
                  </label>
                  <div className="flex gap-2">
                    <span className="inline-flex items-center px-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F1F5F2] dark:bg-[#162B22] text-xs font-semibold whitespace-nowrap">
                      {srcCountryObj?.flag} {srcCountryObj?.dialCode}
                    </span>
                    <input
                      type="tel"
                      required
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(sanitizePhoneDigits(e.target.value))}
                      placeholder="97 12 34 56"
                      className="flex-1 px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-3.5">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-[#123D2B] dark:text-white">
                  <UserPlus className="w-4 h-4 text-[#16834B]" />
                  À qui souhaitez-vous envoyer l’argent ?
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                    Nom complet du bénéficiaire
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Ex : Fatou Maïga"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mb-1">
                    Téléphone du bénéficiaire ({dstCountryObj?.name})
                  </label>
                  <div className="flex gap-2">
                    <span className="inline-flex items-center px-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F1F5F2] dark:bg-[#162B22] text-xs font-semibold whitespace-nowrap">
                      {dstCountryObj?.flag} {dstCountryObj?.dialCode}
                    </span>
                    <input
                      type="tel"
                      required
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(sanitizePhoneDigits(e.target.value))}
                      placeholder="90 12 34 56"
                      className="flex-1 px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Attachment / Mandatory Screenshot */}
            <div
              className={`rounded-2xl p-5 border-2 border-dashed flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                requireScreenshot
                  ? 'bg-[#FFF6EB] dark:bg-[#2F2010] border-[#F28C28]'
                  : 'bg-[#F2FAF5] dark:bg-[#13291F] border-[#8DCBA8] dark:border-[#2A5C44]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    requireScreenshot
                      ? 'bg-[#F28C28]/15 text-[#D97214]'
                      : 'bg-[#16834B]/15 text-[#16834B]'
                  }`}
                >
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#123D2B] dark:text-white">
                    {requireScreenshot
                      ? 'Capture d’écran obligatoire de la transaction *'
                      : 'Ajouter un justificatif (si nécessaire)'}
                  </div>
                  <p className="text-xs text-[#607368] dark:text-[#A9BEB2] mt-0.5">
                    {attachmentName
                      ? `Fichier sélectionné : ${attachmentName}`
                      : 'PDF, JPG, PNG — Pièce d’identité ou reçu Mobile Money (max 5 Mo)'}
                  </p>
                  {requireScreenshot && !attachmentName && (
                    <p className="text-xs text-[#C25D0A] font-medium mt-1">
                      Veuillez ajouter la capture d’écran de la transaction avant de confirmer.
                    </p>
                  )}
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  requireScreenshot
                    ? 'border-[#F28C28] text-[#B85906] bg-white hover:bg-[#FFF0DB]'
                    : 'border-[#16834B] text-[#16834B] bg-white dark:bg-[#0E1C16] hover:bg-[#ECF6F0]'
                }`}
              >
                <Upload className="w-4 h-4" />
                {attachmentName ? 'Changer le fichier' : 'Parcourir un fichier'}
              </button>
            </div>
          </div>

          {/* Right Sticky Summary */}
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCE5DF] dark:border-[#1E362B]">
                <span className="w-8 h-8 rounded-lg bg-[#E6F4EC] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </span>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Estimation de votre transfert
                </h2>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Pays de départ</span>
                  <span className="font-semibold text-[#123D2B] dark:text-white text-right">
                    {srcCountryObj?.flag} {srcCountryObj?.name} ({srcCountryObj?.dialCode})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Pays de destination</span>
                  <span className="font-semibold text-[#123D2B] dark:text-white text-right">
                    {dstCountryObj?.flag} {dstCountryObj?.name} ({dstCountryObj?.dialCode})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Opérateur départ</span>
                  <span className="font-semibold text-[#123D2B] dark:text-white text-right">
                    {srcOpObj?.name || '--'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Opérateur réception</span>
                  <span className="font-semibold text-[#123D2B] dark:text-white text-right">
                    {dstOpObj?.name || '--'}
                  </span>
                </div>

                <div className="pt-3 mt-2 border-t border-[#EDF2EF] dark:border-[#1E362B] space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[#607368] dark:text-[#9CB3A6]">Montant à transférer</span>
                    <span className="font-mono font-bold tabular-nums">
                      {amountInt > 0 ? formatFcfa(amountInt) : '-- FCFA'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#607368] dark:text-[#9CB3A6]">Frais (calcul serveur)</span>
                    <span className="font-mono font-bold tabular-nums">
                      {quoteLoading
                        ? '...'
                        : quote
                        ? formatFcfa(quote.fee)
                        : '-- FCFA'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#ECF6F0] dark:bg-[#163024] p-3.5 flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                    Total à payer
                  </span>
                  <span className="font-mono font-extrabold text-xl text-[#123D2B] dark:text-[#6EE7A0] tabular-nums">
                    {quote ? formatFcfa(quote.totalToPay) : '-- FCFA'}
                  </span>
                </div>
              </div>

              {quoteError && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F28C28]" />
                  <span>{quoteError}</span>
                </div>
              )}

              <div className="rounded-xl bg-[#F4F8F5] dark:bg-[#0E1C16] p-3 text-[11px] text-[#4B5B52] dark:text-[#A9BEB2] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
                <span>
                  Aucun frais n’est appliqué sans règle tarifaire active et validation explicite.
                </span>
              </div>

              <label className="flex items-start gap-2 text-xs text-[#4B5B52] dark:text-[#A9BEB2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-[#CED9D2] text-[#16834B] focus:ring-[#16834B]"
                />
                <span>Je confirme que les informations fournies sont exactes.</span>
              </label>

              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors disabled:bg-[#C6D1CA] disabled:text-[#66766D] disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? 'Enregistrement...' : 'Confirmer ma demande'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => navigate('support')}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                Besoin d’aide ? Consultez notre assistance
              </button>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
