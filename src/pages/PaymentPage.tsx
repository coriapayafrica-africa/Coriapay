import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Headphones,
  Send,
  ShieldCheck,
  Upload,
  Wallet,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { TransferStepper } from '../components/common/TransferStepper';
import { useCoriapay } from '../context/CoriapayContext';
import { loadMerchantAccounts, submitPaymentDeclaration } from '../services/coriapayApi';
import { formatFcfa, safeFileName, sanitizePhoneDigits } from '../utils/format';
import type { MerchantAccount } from '../types/coriapay';

export function PaymentPage() {
  const {
    navigate,
    selectedTransaction,
    transactions,
    setSelectedTransaction,
    countries,
    operators,
    profile,
    reloadUserData,
    pushToast,
  } = useCoriapay();

  const activeTx =
    selectedTransaction ||
    transactions.find((t) => t.status === 'EN_ATTENTE') ||
    null;

  const [merchantAccounts, setMerchantAccounts] = useState<MerchantAccount[]>([]);
  const [operatorId, setOperatorId] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [payerName, setPayerName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paidAt, setPaidAt] = useState(() => {
    const now = new Date();
    return now.toISOString().slice(0, 16);
  });
  const [proofName, setProofName] = useState('');
  const [certified, setCertified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loadMerchantAccounts()
      .then((list) => setMerchantAccounts(list.filter((m) => m.active && m.verified)))
      .catch(() => setMerchantAccounts([]));
  }, []);

  useEffect(() => {
    if (activeTx) {
      setOperatorId(activeTx.sourceOperatorId);
      setPayerName(activeTx.senderName);
      setPayerPhone(sanitizePhoneDigits(activeTx.senderPhone));
      setAmountStr(String(activeTx.totalToPay));
    }
  }, [activeTx]);

  const srcCountry = countries.find((c) => c.code === activeTx?.sourceCountry);
  const dstCountry = countries.find((c) => c.code === activeTx?.destCountry);
  const srcOperators = useMemo(
    () => operators.filter((o) => o.countryCode === activeTx?.sourceCountry && o.active),
    [operators, activeTx?.sourceCountry]
  );

  const matchingMerchants = useMemo(
    () =>
      merchantAccounts.filter(
        (m) =>
          m.countryCode === activeTx?.sourceCountry &&
          (m.operatorId === operatorId || m.operatorId === '*')
      ),
    [merchantAccounts, activeTx?.sourceCountry, operatorId]
  );

  if (!activeTx) {
    return (
      <AppShell title="Finalisez votre paiement">
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-10 text-center">
          <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mb-4">
            Aucune demande de transfert en attente de paiement.
          </p>
          <button
            type="button"
            onClick={() => navigate('new-transfer')}
            className="px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-bold cursor-pointer"
          >
            Créer une nouvelle demande
          </button>
        </div>
      </AppShell>
    );
  }

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(activeTx.reference);
      pushToast('success', 'Référence copiée.');
    } catch {
      pushToast('info', activeTx.reference);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast('error', 'La capture ne doit pas dépasser 5 Mo.');
      return;
    }
    setProofName(safeFileName(file.name));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!paymentReference.trim()) {
      pushToast('error', 'Veuillez saisir la référence de paiement de votre opérateur.');
      return;
    }
    if (!proofName) {
      pushToast('error', 'Veuillez joindre la capture d’écran de la transaction.');
      return;
    }
    if (!certified) {
      pushToast('error', 'Veuillez certifier que ce paiement a réellement été effectué.');
      return;
    }

    const op = operators.find((o) => o.id === operatorId);
    setSubmitting(true);
    try {
      await submitPaymentDeclaration({
        tx: activeTx,
        userId: profile.uid,
        operatorId,
        operatorName: op?.name || activeTx.sourceOperatorName,
        payerPhone: `${srcCountry?.dialCode || ''} ${payerPhone}`.trim(),
        payerName,
        paymentReference,
        amount: parseInt(amountStr.replace(/\D/g, ''), 10) || activeTx.totalToPay,
        paidAt,
        proofName,
      });
      setSelectedTransaction({
        ...activeTx,
        status: 'EN_VERIFICATION',
        paymentStatus: 'DECLARE',
      });
      await reloadUserData();
      setSubmitted(true);
      pushToast(
        'success',
        'Paiement déclaré. Il sera vérifié manuellement par notre équipe avant traitement.'
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Impossible de transmettre la déclaration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Finalisez votre paiement"
      subtitle="Transmettez les informations de votre paiement pour vérification manuelle"
    >
      <div className="space-y-6">
        <TransferStepper currentStep={3} />

        {submitted && (
          <div className="bg-[#ECF6F0] dark:bg-[#163024] border border-[#27AE60]/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#16834B] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Déclaration envoyée pour vérification ({activeTx.reference})
                </h2>
                <p className="text-xs text-[#4B5B52] dark:text-[#BFD3C7] mt-0.5">
                  Une capture d’écran ne confirme jamais automatiquement un paiement. Notre équipe vérifie chaque opération avant de lancer le transfert.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('transactions')}
              className="px-4 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Suivre mon transfert
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Recap + Merchant Config + Instructions */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Récapitulatif du paiement
                </h2>
                <span className="text-[11px] font-bold text-[#F28C28]">En attente</span>
              </div>

              <div className="rounded-xl bg-[#ECF6F0] dark:bg-[#163024] p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[#607368] dark:text-[#A9BEB2]">Référence</div>
                  <div className="font-mono font-bold text-sm text-[#123D2B] dark:text-white">
                    {activeTx.reference}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#244134] text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copier
                </button>
              </div>

              <div className="flex items-center justify-between text-sm font-semibold px-1">
                <span>
                  {srcCountry?.flag} {srcCountry?.name}
                </span>
                <span className="text-[#16834B]">→</span>
                <span>
                  {dstCountry?.flag} {dstCountry?.name}
                </span>
              </div>

              <div className="space-y-2 text-xs pt-2 border-t border-[#EDF2EF] dark:border-[#1E362B]">
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Opérateur prévu</span>
                  <span className="font-semibold">{activeTx.sourceOperatorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Bénéficiaire</span>
                  <span className="font-semibold">{activeTx.recipientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Montant du transfert</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(activeTx.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Frais de service</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(activeTx.fee)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#FFF6EB] dark:bg-[#2F2010] p-3.5 flex items-center justify-between">
                <span className="text-xs font-bold text-[#7D4106] dark:text-[#FCD9B6]">
                  Montant total à payer
                </span>
                <span className="font-mono font-extrabold text-lg text-[#D97214] dark:text-[#F28C28] tabular-nums">
                  {formatFcfa(activeTx.totalToPay)}
                </span>
              </div>
            </div>

            {/* Verified Merchant Accounts */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
              <div className="flex items-center gap-2.5 mb-3">
                <Wallet className="w-5 h-5 text-[#16834B]" />
                <div>
                  <h3 className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                    Moyens de paiement vérifiés
                  </h3>
                  <p className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                    Comptes marchands officiels CORIAPAY
                  </p>
                </div>
              </div>

              {matchingMerchants.length === 0 ? (
                <div className="py-6 text-center rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B] px-4">
                  <Wallet className="w-8 h-8 text-[#92A399] mx-auto mb-2" />
                  <p className="text-xs font-semibold text-[#4B5B52] dark:text-[#BFD3C7]">
                    Aucun moyen de paiement marchand n’est actuellement configuré pour cette opération.
                  </p>
                  <p className="text-[11px] text-[#607368] dark:text-[#9CB3A6] mt-1">
                    Aucune API Mobile Money n’est connectée. Contactez l’assistance si non configuré.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('support')}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    Contacter l’assistance →
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {matchingMerchants.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3.5 rounded-xl bg-[#ECF6F0] dark:bg-[#163024] border border-[#BDE0CC] dark:border-[#26523E] space-y-1 text-xs"
                    >
                      <div className="flex justify-between font-bold text-[#123D2B] dark:text-white">
                        <span>{acc.accountName}</span>
                        <span className="font-mono">{acc.accountNumber}</span>
                      </div>
                      <p className="text-[#4B5B52] dark:text-[#BFD3C7]">{acc.instructions}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment Instructions + Security Alert */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                Instructions de paiement
              </h3>
              <ol className="space-y-2 text-xs text-[#4B5B52] dark:text-[#A9BEB2] list-decimal list-inside leading-relaxed">
                <li>Effectuez le paiement du montant total via le compte marchand vérifié configuré.</li>
                <li>Conservez la référence exacte transmise par votre opérateur Mobile Money.</li>
                <li>Remplissez le formulaire ci-contre et joignez la capture d’écran de la transaction.</li>
              </ol>
              <div className="rounded-xl bg-[#FFF3E6] dark:bg-[#3A2410] border border-[#F28C28]/40 p-3 flex items-start gap-2.5 text-xs text-[#9C4A05] dark:text-[#FCD9B6] font-semibold">
                <AlertTriangle className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <span>
                  Ne communiquez jamais votre code PIN, votre mot de passe Mobile Money ou votre code OTP.
                </span>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCE5DF] dark:border-[#1E362B]">
                <ShieldCheck className="w-5 h-5 text-[#16834B]" />
                <div>
                  <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                    Confirmez votre paiement
                  </h2>
                  <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                    Transmettez les informations de votre paiement pour vérification.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Opérateur utilisé *
                  </label>
                  <select
                    required
                    value={operatorId}
                    onChange={(e) => setOperatorId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  >
                    {srcOperators.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Numéro utilisé pour le paiement *
                  </label>
                  <div className="flex gap-2">
                    <span className="inline-flex items-center px-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F1F5F2] dark:bg-[#162B22] text-xs font-semibold">
                      {srcCountry?.dialCode}
                    </span>
                    <input
                      type="tel"
                      required
                      value={payerPhone}
                      onChange={(e) => setPayerPhone(sanitizePhoneDigits(e.target.value))}
                      placeholder="97 12 34 56"
                      className="flex-1 px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Nom de l’expéditeur du paiement *
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Ex : Jean Koudjo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Montant envoyé (FCFA) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Référence de paiement opérateur *
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Ex : 260515XXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1">
                    Date et heure du paiement *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={paidAt}
                    onChange={(e) => setPaidAt(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#123D2B] dark:text-[#CBE0D3] mb-1.5">
                  Capture d’écran de la transaction *
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={handleFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full rounded-2xl border-2 border-dashed border-[#F28C28] bg-[#FFF8F0] dark:bg-[#2F2010] hover:bg-[#FFF1DF] transition-colors p-7 text-center cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-[#F28C28] mx-auto mb-2" />
                  <div className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                    {proofName ? proofName : 'Ajouter la capture d’écran'}
                  </div>
                  <div className="text-xs text-[#607368] dark:text-[#FCD9B6]/80 mt-1">
                    JPG, PNG, PDF · Taille maximale : 5 Mo
                  </div>
                </button>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#4B5B52] dark:text-[#A9BEB2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={certified}
                  onChange={(e) => setCertified(e.target.checked)}
                  className="mt-0.5 rounded border-[#CED9D2] text-[#16834B] focus:ring-[#16834B]"
                />
                <span>
                  Je certifie que les informations fournies correspondent à un paiement que j’ai réellement effectué.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || submitted || activeTx.status !== 'EN_ATTENTE'}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors disabled:opacity-55 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Transmission...' : 'Envoyer mon paiement pour vérification'}
              </button>

              <p className="text-center text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                Une capture d’écran ne valide jamais automatiquement un paiement. Vérification humaine obligatoire.
              </p>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
